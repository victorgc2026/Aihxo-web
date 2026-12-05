-- Requires workshop-materials-proposal.sql. Test before installing.
begin;
create schema if not exists aihxo_workshop_private;
revoke all on schema aihxo_workshop_private from public,anon,authenticated;
grant usage on schema aihxo_workshop_private to authenticated;
create table public.workshop_purchase_material_lines (
 id uuid primary key default gen_random_uuid(),
 purchase_id uuid not null references public.purchases(id) on delete restrict,
 material_id uuid not null references public.workshop_materials(id),
 invoice_line_ref text not null check(length(trim(invoice_line_ref))>0),
 ordered_quantity numeric not null check(ordered_quantity>0 and ordered_quantity::text not in ('NaN','Infinity','-Infinity')),
 received_quantity numeric not null default 0 check(received_quantity>=0 and received_quantity<=ordered_quantity),
 total_cost numeric check(total_cost>=0 and total_cost::text not in ('NaN','Infinity','-Infinity')),
 created_at timestamptz not null default now(),
 unique(purchase_id,invoice_line_ref)
);
alter table public.workshop_purchase_material_lines enable row level security;
revoke all on public.workshop_purchase_material_lines from public,anon,authenticated;
grant select,insert,update on public.workshop_purchase_material_lines to authenticated;
create policy workshop_purchase_access on public.workshop_purchase_material_lines for all to authenticated
using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))))
with check (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))));
create index workshop_purchase_material_idx on public.workshop_purchase_material_lines(material_id);
create function aihxo_workshop_private.workshop_receive_material_line(p_line uuid) returns text language plpgsql security definer set search_path='' as $$
declare l public.workshop_purchase_material_lines%rowtype; q numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce(auth.jwt()->>'email',''))) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select * into l from public.workshop_purchase_material_lines where id=p_line for update;
 if not found then raise exception 'Línea de compra no disponible'; end if;
 q:=l.ordered_quantity-l.received_quantity;
 if q=0 then return 'Ya recibido'; end if;
 insert into public.workshop_material_movements(material_id,delta,reason,reference)
 values(l.material_id,q,'Recepción compra consumibles',l.id::text);
 update public.workshop_purchase_material_lines set received_quantity=ordered_quantity where id=l.id;
 return 'Recepción registrada';
end $$;
revoke all on function aihxo_workshop_private.workshop_receive_material_line(uuid) from public,anon,authenticated;
grant execute on function aihxo_workshop_private.workshop_receive_material_line(uuid) to authenticated;
create function public.workshop_receive_material_line(p_line uuid) returns text language sql security invoker set search_path='' as $$ select aihxo_workshop_private.workshop_receive_material_line(p_line) $$;
revoke all on function public.workshop_receive_material_line(uuid) from public,anon;
grant execute on function public.workshop_receive_material_line(uuid) to authenticated;
revoke insert,update,delete on public.workshop_purchase_material_lines from authenticated;
grant insert(purchase_id,material_id,invoice_line_ref,ordered_quantity,total_cost) on public.workshop_purchase_material_lines to authenticated;
commit;