-- Requires workshop-materials-proposal.sql. Test before installing.
begin;
create table public.workshop_purchase_material_lines (
 id uuid primary key default gen_random_uuid(),
 purchase_id uuid not null references public.purchases(id) on delete restrict,
 material_id uuid not null references public.workshop_materials(id),
 invoice_line_ref text not null check(length(trim(invoice_line_ref))>0),
 ordered_quantity numeric not null check(ordered_quantity>0),
 received_quantity numeric not null default 0 check(received_quantity>=0 and received_quantity<=ordered_quantity),
 total_cost numeric check(total_cost>=0),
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
create function public.workshop_receive_material_line(p_line uuid) returns text language plpgsql security invoker set search_path='' as $$
declare l public.workshop_purchase_material_lines%rowtype; q numeric;
begin
 select * into l from public.workshop_purchase_material_lines where id=p_line for update;
 if not found then raise exception 'Línea de compra no disponible'; end if;
 q:=l.ordered_quantity-l.received_quantity;
 if q=0 then return 'Ya recibido'; end if;
 insert into public.workshop_material_movements(material_id,delta,reason,reference)
 values(l.material_id,q,'Recepción compra consumibles',l.id::text);
 update public.workshop_purchase_material_lines set received_quantity=ordered_quantity where id=l.id;
 return 'Recepción registrada';
end $$;
revoke all on function public.workshop_receive_material_line(uuid) from public,anon;
grant execute on function public.workshop_receive_material_line(uuid) to authenticated;
commit;