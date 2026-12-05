-- Requires custom_order_items. Review in staging before production.
begin;
create schema if not exists aihxo_workshop_private;
revoke all on schema aihxo_workshop_private from public,anon,authenticated;
grant usage on schema aihxo_workshop_private to authenticated;
create table public.workshop_order_line_status (
 line_id uuid primary key references public.custom_order_items(id) on delete cascade,
 job_id uuid not null unique,
 source_updated_at timestamptz not null,
 state text not null check(state in ('Pendiente','En curso','Bloqueado','Terminado','Entregado')),
 result text not null check(result in ('Pendiente','Aprobado','Rechazado','Mejorable')),
 phases jsonb not null default '{}'::jsonb check(jsonb_typeof(phases)='object'),
 imported_at timestamptz not null default now()
);
alter table public.workshop_order_line_status enable row level security;
revoke all on public.workshop_order_line_status from public,anon,authenticated;
grant select,insert,update on public.workshop_order_line_status to authenticated;
create policy workshop_status_access on public.workshop_order_line_status for all to authenticated
using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))))
with check (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))));
create function aihxo_workshop_private.workshop_import_line_status(p_order uuid,p_line uuid,p_job uuid,p_updated timestamptz,p_state text,p_result text,p_phases jsonb) returns text language plpgsql security definer set search_path='' as $$
declare old public.workshop_order_line_status%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce(auth.jwt()->>'email',''))) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 perform id from public.custom_order_items where id=p_line and order_id=p_order for update;
 if not found then raise exception 'El artículo no pertenece al pedido'; end if;
 if p_updated is null or p_updated>now()+interval '5 minutes' then raise exception 'Fecha no válida'; end if;
 if p_phases is null or jsonb_typeof(p_phases)<>'object' or length(p_phases::text)>4096 then raise exception 'Fases no válidas'; end if;
 if exists(select 1 from jsonb_each_text(p_phases) e where e.key not in ('Diseño','Preparación del archivo','Impresión','Transferencia o sublimación','Control de calidad','Embalaje','Entrega') or e.value is null or e.value not in ('Pendiente','En curso','Bloqueado','Terminado','Entregado')) then raise exception 'Fase desconocida'; end if;
 select * into old from public.workshop_order_line_status where line_id=p_line;
 if found then
 if old.job_id<>p_job then raise exception 'Ya existe otra ficha de Taller vinculada'; end if;
 if old.source_updated_at>=p_updated then return 'Estado igual o más reciente ya importado'; end if;
 end if;
 insert into public.workshop_order_line_status(line_id,job_id,source_updated_at,state,result,phases)
 values(p_line,p_job,p_updated,p_state,p_result,p_phases)
 on conflict(line_id) do update set source_updated_at=excluded.source_updated_at,state=excluded.state,result=excluded.result,phases=excluded.phases,imported_at=now();
 return 'Estado importado';
end $$;
revoke all on function aihxo_workshop_private.workshop_import_line_status(uuid,uuid,uuid,timestamptz,text,text,jsonb) from public,anon,authenticated;
grant execute on function aihxo_workshop_private.workshop_import_line_status(uuid,uuid,uuid,timestamptz,text,text,jsonb) to authenticated;
create function public.workshop_import_line_status(p_order uuid,p_line uuid,p_job uuid,p_updated timestamptz,p_state text,p_result text,p_phases jsonb) returns text language sql security invoker set search_path='' as $$ select aihxo_workshop_private.workshop_import_line_status(p_order,p_line,p_job,p_updated,p_state,p_result,p_phases) $$;
revoke all on function public.workshop_import_line_status(uuid,uuid,uuid,timestamptz,text,text,jsonb) from public,anon;
grant execute on function public.workshop_import_line_status(uuid,uuid,uuid,timestamptz,text,text,jsonb) to authenticated;
revoke insert,update,delete on public.workshop_order_line_status from authenticated;
commit;