-- AIHXO: propuesta de instalación, ejecutar únicamente tras pruebas.
begin;
create table public.workshop_materials (
 id uuid primary key default gen_random_uuid(),
 sku text not null unique check(length(trim(sku))>0),
 name text not null check(length(trim(name))>0),
 family text not null,
 color text not null default '',
 supplier_id uuid references public.suppliers(id),
 unit text not null check(unit in ('ud','hoja','cm','cm2','ml','g')),
 width_cm numeric check(width_cm>0 and width_cm::text not in ('NaN','Infinity','-Infinity')),
 min_stock numeric not null default 0 check(min_stock>=0 and min_stock::text not in ('NaN','Infinity','-Infinity')),
 unit_cost numeric check(unit_cost>=0 and unit_cost::text not in ('NaN','Infinity','-Infinity')),
 location text not null default '',
 notes text not null default '',
 created_at timestamptz not null default now()
);
create table public.workshop_material_movements (
 id uuid primary key default gen_random_uuid(),
 material_id uuid not null references public.workshop_materials(id),
 delta numeric not null check(delta<>0 and delta::text not in ('NaN','Infinity','-Infinity')),
 reason text not null check(length(trim(reason))>0),
 reference text not null default '',
 created_by uuid not null default auth.uid(),
 created_at timestamptz not null default now()
);
alter table public.workshop_materials enable row level security;
alter table public.workshop_material_movements enable row level security;
revoke all on public.workshop_materials,public.workshop_material_movements from public,anon,authenticated;
grant select,insert on public.workshop_materials to authenticated;
grant update(name,family,color,supplier_id,width_cm,min_stock,unit_cost,location,notes) on public.workshop_materials to authenticated;
grant select,insert on public.workshop_material_movements to authenticated;
create policy workshop_material_access on public.workshop_materials for all to authenticated
using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))))
with check (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))));
create policy workshop_movement_read on public.workshop_material_movements for select to authenticated
using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))));
create policy workshop_movement_add on public.workshop_material_movements for insert to authenticated
with check (created_by=(select auth.uid()) and exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))));
create index workshop_material_movement_lookup on public.workshop_material_movements(material_id);
create function public.workshop_check_movement() returns trigger language plpgsql security invoker set search_path='' as $$
declare u text; q numeric;
begin
 select unit into u from public.workshop_materials where id=new.material_id for update;
 if not found then raise exception 'Material no disponible'; end if;
 if u in ('ud','hoja') and new.delta<>trunc(new.delta) then raise exception 'Cantidad entera requerida'; end if;
 select coalesce(sum(delta),0) into q from public.workshop_material_movements where material_id=new.material_id;
 if q+new.delta<0 then raise exception 'Stock insuficiente'; end if;
 return new;
end $$;
revoke execute on function public.workshop_check_movement() from public,anon;
grant execute on function public.workshop_check_movement() to authenticated;
create trigger workshop_movement_guard before insert on public.workshop_material_movements for each row execute function public.workshop_check_movement();
create view public.workshop_material_balances with (security_invoker=true) as
select m.*,coalesce((select sum(delta) from public.workshop_material_movements where material_id=m.id),0) as quantity from public.workshop_materials m;
revoke all on public.workshop_material_balances from public,anon,authenticated;
grant select on public.workshop_material_balances to authenticated;
commit;