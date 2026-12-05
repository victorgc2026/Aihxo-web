-- Requires custom-order-stock-link-proposal.sql. Test before installation.
begin;
create schema if not exists aihxo_workshop_private;
revoke all on schema aihxo_workshop_private from public,anon,authenticated;
grant usage on schema aihxo_workshop_private to authenticated;
create table public.custom_order_stock_allocations (
 line_id uuid primary key references public.custom_order_items(id) on delete restrict,
 item_id uuid not null references public.base_stock_items(id),
 quantity integer not null check(quantity>0),
 allocated_at timestamptz not null default now(),
 returned_at timestamptz,
 returned_reason text
);
alter table public.custom_order_stock_allocations enable row level security;
revoke all on public.custom_order_stock_allocations from public,anon,authenticated;
grant select,insert,update on public.custom_order_stock_allocations to authenticated;
create policy allocation_access on public.custom_order_stock_allocations for all to authenticated
using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))))
with check (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>'email',''))));
create function aihxo_workshop_private.workshop_allocate_order_line(p_line uuid) returns text language plpgsql security definer set search_path='' as $$
declare l public.custom_order_items%rowtype; o public.orders%rowtype; a public.custom_order_stock_allocations%rowtype; q integer;
begin
 if auth.uid() is null or not exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce(auth.jwt()->>'email',''))) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 select * into l from public.custom_order_items where id=p_line for update;
 if not found or l.base_stock_item_id is null or l.mug_model_id is not null then raise exception 'Línea sin referencia de inventario base'; end if;
 select * into o from public.orders where id=l.order_id for update;
 if not found or lower(coalesce(o.status,'')) in ('cancelado','entregado','enviado','terminado') then raise exception 'Estado del pedido incompatible'; end if;
 if o.base_stock_item_id is not null or coalesce(o.base_stock_allocated,false) or coalesce(jsonb_array_length(case when jsonb_typeof(o.order_lines::jsonb)='array' then o.order_lines::jsonb else '[]'::jsonb end),0)>0 then raise exception 'Pedido con sistema anterior de stock: revisar manualmente'; end if;
 select * into a from public.custom_order_stock_allocations where line_id=p_line;
 if found then
 if a.returned_at is not null then raise exception 'Línea devuelta; requiere revisión manual'; end if;
 return 'Ya asignado';
 end if;
 select quantity into q from public.base_stock_items where id=l.base_stock_item_id and active for update;
 if not found then raise exception 'Referencia no disponible'; end if;
 if q<l.quantity then return 'Sin stock suficiente'; end if;
 update public.base_stock_items set quantity=q-l.quantity,updated_at=now() where id=l.base_stock_item_id;
 insert into public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
 values(l.base_stock_item_id,'salida',-l.quantity,q,q-l.quantity,'Asignación pedido personalizado · '||p_line::text);
 insert into public.custom_order_stock_allocations(line_id,item_id,quantity) values(p_line,l.base_stock_item_id,l.quantity);
 return 'Asignado';
end $$;
revoke all on function aihxo_workshop_private.workshop_allocate_order_line(uuid) from public,anon,authenticated;
grant execute on function aihxo_workshop_private.workshop_allocate_order_line(uuid) to authenticated;
create function public.workshop_allocate_order_line(p_line uuid) returns text language sql security invoker set search_path='' as $$ select aihxo_workshop_private.workshop_allocate_order_line(p_line) $$;
create function aihxo_workshop_private.workshop_return_order_line(p_line uuid,p_reason text) returns text language plpgsql security definer set search_path='' as $$
declare l public.custom_order_items%rowtype; a public.custom_order_stock_allocations%rowtype; q integer;
begin
 if auth.uid() is null or not exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce(auth.jwt()->>'email',''))) then raise exception 'Acceso no autorizado' using errcode='42501'; end if;
 if length(trim(coalesce(p_reason,'')))=0 then raise exception 'Motivo obligatorio'; end if;
 select * into l from public.custom_order_items where id=p_line for update;
 if not found then raise exception 'Línea no disponible'; end if;
 if exists(select 1 from public.orders where id=l.order_id and lower(coalesce(status,'')) in ('entregado','enviado')) then raise exception 'Pedido entregado o enviado: requiere revisión manual'; end if;
 select * into a from public.custom_order_stock_allocations where line_id=p_line for update;
 if not found then raise exception 'Línea no asignada'; end if;
 if a.returned_at is not null then return 'Ya devuelto'; end if;
 select quantity into q from public.base_stock_items where id=a.item_id and active for update;
 if not found then raise exception 'Referencia no disponible'; end if;
 update public.base_stock_items set quantity=q+a.quantity,updated_at=now() where id=a.item_id;
 insert into public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
 values(a.item_id,'entrada',a.quantity,q,q+a.quantity,'Devolución pedido personalizado · '||p_line::text||' · '||p_reason);
 update public.custom_order_stock_allocations set returned_at=now(),returned_reason=p_reason where line_id=p_line;
 return 'Devuelto';
end $$;
revoke all on function aihxo_workshop_private.workshop_return_order_line(uuid,text) from public,anon,authenticated;
grant execute on function aihxo_workshop_private.workshop_return_order_line(uuid,text) to authenticated;
create function public.workshop_return_order_line(p_line uuid,p_reason text) returns text language sql security invoker set search_path='' as $$ select aihxo_workshop_private.workshop_return_order_line(p_line,p_reason) $$;
revoke all on function public.workshop_allocate_order_line(uuid),public.workshop_return_order_line(uuid,text) from public,anon;
grant execute on function public.workshop_allocate_order_line(uuid),public.workshop_return_order_line(uuid,text) to authenticated;
revoke insert,update,delete on public.custom_order_stock_allocations from authenticated;
commit;