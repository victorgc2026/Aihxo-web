-- Requires workshop-materials-proposal.sql. Review and test before installation.
begin;
create schema if not exists aihxo_workshop_private;
revoke all on schema aihxo_workshop_private from public,anon,authenticated;
grant usage on schema aihxo_workshop_private to authenticated;
create table public.workshop_cricut_projects (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name))>0),
 order_reference text not null default '',
 design_url text,
 technique text not null default 'Vinilo adhesivo',
 status text not null default 'Pendiente' check(status in ('Pendiente','En curso','Terminado','Cancelado')),
 mirror boolean not null default false,
 tool text not null default '',
 notes text not null default '',
 created_at timestamptz not null default now()
);
create table public.workshop_material_pieces (
 id uuid primary key default gen_random_uuid(),
 material_id uuid not null references public.workshop_materials(id),
 parent_id uuid references public.workshop_material_pieces(id),
 kind text not null check(kind in ('Rollo','Retal','Hoja')),
 width_cm numeric not null check(width_cm>0 and width_cm<=10000),
 length_cm numeric not null check(length_cm>0 and length_cm<=100000),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.workshop_cricut_cuts (
 id uuid primary key default gen_random_uuid(),
 piece_id uuid not null unique references public.workshop_material_pieces(id),
 project_id uuid references public.workshop_cricut_projects(id),
 width_cm numeric not null check(width_cm>0),
 length_cm numeric not null check(length_cm>0),
 consumed_cm2 numeric generated always as (width_cm*length_cm) stored,
 created_at timestamptz not null default now()
);
do $$
declare t text;
begin
 foreach t in array array['workshop_cricut_projects','workshop_material_pieces','workshop_cricut_cuts'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update on public.%I to authenticated',t);
 execute format('create policy workshop_access on public.%I for all to authenticated using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>''email'','''')))) with check (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>''email'',''''))))',t);
 end loop;
end $$;
create index workshop_piece_material_idx on public.workshop_material_pieces(material_id);
create index workshop_cut_project_idx on public.workshop_cricut_cuts(project_id);
-- Reserve existing area, without adding stock again.
create function aihxo_workshop_private.workshop_register_piece(p_material uuid,p_kind text,p_width numeric,p_length numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare u text; q numeric; allocated numeric; result uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce(auth.jwt()->>'email',''))) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select unit into u from public.workshop_materials where id=p_material for update;
 if not found or u<>'cm2' then raise exception 'Se requiere una referencia en cm2'; end if;
 if p_width is null or p_length is null or p_width<=0 or p_length<=0 or p_width::text in ('NaN','Infinity','-Infinity') or p_length::text in ('NaN','Infinity','-Infinity') then raise exception 'Dimensiones incorrectas'; end if;
 select coalesce(sum(delta),0) into q from public.workshop_material_movements where material_id=p_material;
 select coalesce(sum(width_cm*length_cm),0) into allocated from public.workshop_material_pieces where material_id=p_material and active;
 if p_width*p_length>q-allocated then raise exception 'No hay superficie sin asignar suficiente'; end if;
 insert into public.workshop_material_pieces(material_id,kind,width_cm,length_cm) values(p_material,p_kind,p_width,p_length) returning id into result;
 return result;
end $$;
revoke all on function aihxo_workshop_private.workshop_register_piece(uuid,text,numeric,numeric) from public,anon,authenticated;
grant execute on function aihxo_workshop_private.workshop_register_piece(uuid,text,numeric,numeric) to authenticated;
create function public.workshop_register_piece(p_material uuid,p_kind text,p_width numeric,p_length numeric) returns uuid language sql security invoker set search_path='' as $$ select aihxo_workshop_private.workshop_register_piece(p_material,p_kind,p_width,p_length) $$;
create function aihxo_workshop_private.workshop_record_cut(p_piece uuid,p_project uuid,p_width numeric,p_length numeric) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.workshop_material_pieces%rowtype; mid uuid; result uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce(auth.jwt()->>'email',''))) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select material_id into mid from public.workshop_material_pieces where id=p_piece;
 perform id from public.workshop_materials where id=mid for update;
 select * into p from public.workshop_material_pieces where id=p_piece for update;
 if not found or not p.active then raise exception 'Pieza ya consumida o no disponible'; end if;
 if p_width is null or p_length is null or p_width<=0 or p_length<=0 or p_width::text in ('NaN','Infinity','-Infinity') or p_length::text in ('NaN','Infinity','-Infinity') or p_width>p.width_cm or p_length>p.length_cm then raise exception 'El corte no cabe'; end if;
 update public.workshop_material_pieces set active=false where id=p.id;
 if p.length_cm>p_length then
 insert into public.workshop_material_pieces(material_id,parent_id,kind,width_cm,length_cm) values(p.material_id,p.id,p.kind,p.width_cm,p.length_cm-p_length);
 end if;
 if p.width_cm>p_width then
 insert into public.workshop_material_pieces(material_id,parent_id,kind,width_cm,length_cm) values(p.material_id,p.id,'Retal',p.width_cm-p_width,p_length);
 end if;
 insert into public.workshop_cricut_cuts(piece_id,project_id,width_cm,length_cm) values(p.id,p_project,p_width,p_length) returning id into result;
 insert into public.workshop_material_movements(material_id,delta,reason,reference) values(p.material_id,-p_width*p_length,'Corte Cricut',result::text);
 return result;
end $$;
revoke all on function aihxo_workshop_private.workshop_record_cut(uuid,uuid,numeric,numeric) from public,anon,authenticated;
grant execute on function aihxo_workshop_private.workshop_record_cut(uuid,uuid,numeric,numeric) to authenticated;
create function public.workshop_record_cut(p_piece uuid,p_project uuid,p_width numeric,p_length numeric) returns uuid language sql security invoker set search_path='' as $$ select aihxo_workshop_private.workshop_record_cut(p_piece,p_project,p_width,p_length) $$;
revoke all on function public.workshop_register_piece(uuid,text,numeric,numeric),public.workshop_record_cut(uuid,uuid,numeric,numeric) from public,anon;
grant execute on function public.workshop_register_piece(uuid,text,numeric,numeric),public.workshop_record_cut(uuid,uuid,numeric,numeric) to authenticated;
-- Also prevent manual withdrawals that would consume already assigned physical pieces.
create or replace function public.workshop_check_movement() returns trigger language plpgsql security invoker set search_path='' as $$
declare u text; q numeric; allocated numeric;
begin
 select unit into u from public.workshop_materials where id=new.material_id for update;
 if not found then raise exception 'Material no disponible'; end if;
 if u in ('ud','hoja') and new.delta<>trunc(new.delta) then raise exception 'Cantidad entera requerida'; end if;
 select coalesce(sum(delta),0) into q from public.workshop_material_movements where material_id=new.material_id;
 select coalesce(sum(width_cm*length_cm),0) into allocated from public.workshop_material_pieces where material_id=new.material_id and active;
 if q+new.delta<allocated then raise exception 'Stock insuficiente o asignado a piezas'; end if;
 return new;
end $$;
revoke insert,update,delete on public.workshop_material_pieces from authenticated;
revoke insert,update,delete on public.workshop_cricut_cuts from authenticated;
commit;