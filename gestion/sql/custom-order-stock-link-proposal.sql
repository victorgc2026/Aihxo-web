-- Additive proposal; does not allocate or deduct stock.
begin;
alter table public.custom_order_items add column base_stock_item_id uuid references public.base_stock_items(id);
create index custom_order_items_base_stock_idx on public.custom_order_items(base_stock_item_id);
commit;