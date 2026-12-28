create role anon; create role authenticated; create schema auth; create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$; create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$; grant usage on schema auth to anon,authenticated;
create table public.suppliers(id uuid primary key default gen_random_uuid());
create table public.marketing_leads(id uuid primary key default gen_random_uuid());
create table public.marketing_campaigns(id uuid primary key default gen_random_uuid());
create table public.supplier_references(id uuid primary key default gen_random_uuid());
create table public.stock_movements(product_id uuid,movement_type text,quantity integer,previous_stock integer,new_stock integer,reason text,created_by text);
create table public.base_stock_items(id uuid default gen_random_uuid() not null,garment_type text default 'Camiseta'::text not null,supplier text default ''::text not null,supplier_model text default ''::text not null,audience text default 'Unisex'::text not null,color text not null,size text not null,quantity integer default 0 not null,min_stock integer default 3 not null,unit_cost numeric default 0 not null,notes text default ''::text not null,created_at timestamp with time zone default now() not null,updated_at timestamp with time zone default now() not null,garment_id uuid,barcode text,internal_sku text,supplier_id uuid,location_code text default 'ALM-01'::text not null,reserved_quantity integer default 0 not null,reorder_quantity integer default 0 not null,lifecycle_status text default 'active'::text not null,active boolean default true not null,cost_updated_at timestamp with time zone);
create table public.base_stock_movements(id uuid default gen_random_uuid() not null,item_id uuid not null,movement_type text not null,quantity_delta integer not null,previous_quantity integer not null,new_quantity integer not null,reason text default ''::text not null,created_by uuid default auth.uid(),created_at timestamp with time zone default now() not null);
create table public.customers(id uuid default gen_random_uuid() not null,name text not null,contact text,created_at timestamp with time zone default now() not null,surname text,email text,phone text,address text,postal_code text,city text,notes text,customer_segment text,acquisition_source text,marketing_consent boolean default false not null,birthday date,last_marketing_contact_at timestamp with time zone);
create table public.garments(id uuid default gen_random_uuid() not null,manufacturer text not null,model text not null,garment_type text,audience text,sizes jsonb default '[]'::jsonb not null,colors jsonb default '[]'::jsonb not null,grammage text,size_guide_url text,size_guide_storage_path text,active boolean default true not null,created_at timestamp with time zone default now() not null,updated_at timestamp with time zone default now() not null,size_measurements jsonb default '{}'::jsonb not null,color_map jsonb default '{}'::jsonb not null,sku text);
create table public.inventory_cycle_lines(id uuid default gen_random_uuid() not null,cycle_id uuid not null,item_id uuid not null,previous_quantity integer default 0 not null,counted_quantity integer,counted_at timestamp with time zone);
create table public.inventory_cycles(id uuid default gen_random_uuid() not null,status text default 'active'::text not null,started_at timestamp with time zone default now() not null,finished_at timestamp with time zone,notes text);
create table public.orders(id uuid default gen_random_uuid() not null,order_number text not null,customer_id uuid,customer_name text not null,contact text,product_id uuid,product_name text not null,size text,color text,design text,quantity integer not null,unit_price numeric not null,shipping numeric default 0 not null,total numeric not null,product_cost numeric not null,status text default 'Pendiente'::text not null,order_date date default CURRENT_DATE not null,created_at timestamp with time zone default now() not null,base_stock_item_id uuid,base_stock_quantity integer default 0 not null,order_type text,design_front_path text,design_back_path text,production_status text default 'Pendiente'::text not null,design_approval_status text default 'No aplica'::text not null,dtf_status text default 'Pendiente'::text not null,production_notes text,production_updated_at timestamp with time zone,payment_status text default 'Pendiente'::text not null,payment_method text,amount_paid numeric default 0 not null,paid_at timestamp with time zone,garment_actual_cost numeric default 0 not null,dtf_actual_cost numeric default 0 not null,packaging_cost numeric default 0 not null,supplier_shipping_cost numeric default 0 not null,extras_actual_cost numeric default 0 not null,internal_notes text,design_brief text,design_status text default 'Pendiente'::text not null,design_revision_count integer default 0 not null,design_due_date date,ironed_at timestamp with time zone,packed_at timestamp with time zone,base_stock_allocated boolean default false not null,base_stock_waiting_since timestamp with time zone,base_stock_allocated_at timestamp with time zone,design_source text default 'aihxo'::text not null,customer_file_final boolean default false not null,ai_design_allowed boolean default true not null,ai_last_action text,ai_last_action_at timestamp with time zone,ai_order_analysis text,ai_customer_message text,ai_design_brief text,ai_result_updated_at timestamp with time zone,order_lines jsonb default '[]'::jsonb not null,print_zones jsonb default '[]'::jsonb not null,estimated_costs jsonb default '{}'::jsonb not null,outbound_shipping_cost numeric,marketing_source text,marketing_campaign_id uuid,marketing_lead_id uuid,referral_code text);
create table public.products(id uuid default gen_random_uuid() not null,sku text not null,category text not null,model text not null,size text,color text,garment_cost numeric default 0 not null,dtf_cost numeric default 0 not null,extras_cost numeric default 0 not null,sale_price numeric default 0 not null,stock integer default 0 not null,created_at timestamp with time zone default now() not null,material text,grammage text,fabric text,fit text,care text,features text,measurements jsonb default '{}'::jsonb not null,image_url text,gallery jsonb default '[]'::jsonb not null,price_one_print numeric,price_two_print numeric,supplier_model text,supplier text,purchase_cost numeric,commercial_visibility text default 'normal'::text not null,garment_id uuid,allowed_sizes jsonb default '[]'::jsonb not null,allowed_colors jsonb default '[]'::jsonb not null,legacy_variant boolean default false not null,homepage_image_url text,orderable_when_out_of_stock boolean default true not null,sales_disabled boolean default false not null,web_audience text,web_published boolean,web_novelty boolean,web_sort_order integer,seo_title text,seo_description text,seo_image_url text);
create table public.purchase_lines(id uuid default gen_random_uuid() not null,purchase_id uuid not null,item_id uuid not null,ordered_quantity integer default 0 not null,received_quantity integer default 0 not null,unit_cost numeric default 0 not null,created_at timestamp with time zone default now() not null,updated_at timestamp with time zone default now() not null,supplier_reference_id uuid,source_description text,source_sku text,source_reference text,source_color text,source_size text);
create table public.purchases(id uuid default gen_random_uuid() not null,supplier_id uuid,purchase_number text not null,description text not null,amount numeric default 0 not null,purchase_date date default CURRENT_DATE not null,status text default 'Recibida'::text not null,notes text,created_at timestamp with time zone default now() not null,receipt_path text,receipt_name text,receipt_mime text,extracted_data jsonb default '{}'::jsonb not null,external_invoice_number text,external_order_number text,supplier_invoice_date date);
alter table public.products add constraint "products_commercial_visibility_check" CHECK ((commercial_visibility = ANY (ARRAY['destacado'::text, 'prioritario'::text, 'normal'::text, 'baja'::text, 'oculto'::text])));
alter table public.products add constraint "products_pkey" PRIMARY KEY (id);
alter table public.products add constraint "products_sku_key" UNIQUE (sku);
alter table public.customers add constraint "customers_pkey" PRIMARY KEY (id);
alter table public.orders add constraint "orders_design_source_check" CHECK ((design_source = ANY (ARRAY['customer_final'::text, 'customer_reference'::text, 'aihxo'::text, 'ai_assisted'::text])));
alter table public.orders add constraint "orders_quantity_check" CHECK ((quantity > 0));
alter table public.orders add constraint "orders_base_stock_quantity_check" CHECK ((base_stock_quantity >= 0));
alter table public.orders add constraint "orders_pkey" PRIMARY KEY (id);
alter table public.orders add constraint "orders_order_number_key" UNIQUE (order_number);
alter table public.purchases add constraint "purchases_amount_check" CHECK ((amount >= (0)::numeric));
alter table public.purchases add constraint "purchases_pkey" PRIMARY KEY (id);
alter table public.purchases add constraint "purchases_purchase_number_key" UNIQUE (purchase_number);
alter table public.base_stock_items add constraint "base_stock_items_lifecycle_status_check" CHECK ((lifecycle_status = ANY (ARRAY['active'::text, 'discontinued'::text, 'blocked'::text])));
alter table public.base_stock_items add constraint "base_stock_items_reorder_quantity_check" CHECK ((reorder_quantity >= 0));
alter table public.base_stock_items add constraint "base_stock_items_quantity_check" CHECK ((quantity >= 0));
alter table public.base_stock_items add constraint "base_stock_items_min_stock_check" CHECK ((min_stock >= 0));
alter table public.base_stock_items add constraint "base_stock_items_reserved_quantity_check" CHECK ((reserved_quantity >= 0));
alter table public.base_stock_items add constraint "base_stock_items_unit_cost_check" CHECK ((unit_cost >= (0)::numeric));
alter table public.base_stock_items add constraint "base_stock_items_pkey" PRIMARY KEY (id);
alter table public.base_stock_movements add constraint "base_stock_movements_movement_type_check" CHECK ((movement_type = ANY (ARRAY['entrada'::text, 'salida'::text, 'ajuste'::text])));
alter table public.base_stock_movements add constraint "base_stock_movements_new_quantity_check" CHECK ((new_quantity >= 0));
alter table public.base_stock_movements add constraint "base_stock_movements_previous_quantity_check" CHECK ((previous_quantity >= 0));
alter table public.base_stock_movements add constraint "base_stock_movements_pkey" PRIMARY KEY (id);
alter table public.garments add constraint "garments_pkey" PRIMARY KEY (id);
alter table public.inventory_cycles add constraint "inventory_cycles_pkey" PRIMARY KEY (id);
alter table public.inventory_cycle_lines add constraint "inventory_cycle_lines_pkey" PRIMARY KEY (id);
alter table public.inventory_cycle_lines add constraint "inventory_cycle_lines_cycle_id_item_id_key" UNIQUE (cycle_id, item_id);
alter table public.purchase_lines add constraint "purchase_lines_received_quantity_check" CHECK ((received_quantity >= 0));
alter table public.purchase_lines add constraint "purchase_lines_ordered_quantity_check" CHECK ((ordered_quantity >= 0));
alter table public.purchase_lines add constraint "purchase_lines_pkey" PRIMARY KEY (id);
alter table public.purchase_lines add constraint "purchase_lines_purchase_id_item_id_key" UNIQUE (purchase_id, item_id);
alter table public.products add constraint "products_garment_id_fkey" FOREIGN KEY (garment_id) REFERENCES garments(id) ON DELETE SET NULL;
alter table public.orders add constraint "orders_marketing_lead_id_fkey" FOREIGN KEY (marketing_lead_id) REFERENCES marketing_leads(id) ON DELETE SET NULL;
alter table public.orders add constraint "orders_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table public.orders add constraint "orders_base_stock_item_id_fkey" FOREIGN KEY (base_stock_item_id) REFERENCES base_stock_items(id) ON DELETE SET NULL;
alter table public.orders add constraint "orders_marketing_campaign_id_fkey" FOREIGN KEY (marketing_campaign_id) REFERENCES marketing_campaigns(id) ON DELETE SET NULL;
alter table public.orders add constraint "orders_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES customers(id);
alter table public.purchases add constraint "purchases_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL;
alter table public.base_stock_items add constraint "base_stock_items_garment_id_fkey" FOREIGN KEY (garment_id) REFERENCES garments(id) ON DELETE RESTRICT;
alter table public.base_stock_items add constraint "base_stock_items_supplier_id_fkey" FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL;
alter table public.base_stock_movements add constraint "base_stock_movements_item_id_fkey" FOREIGN KEY (item_id) REFERENCES base_stock_items(id) ON DELETE CASCADE;
alter table public.inventory_cycle_lines add constraint "inventory_cycle_lines_cycle_id_fkey" FOREIGN KEY (cycle_id) REFERENCES inventory_cycles(id) ON DELETE CASCADE;
alter table public.inventory_cycle_lines add constraint "inventory_cycle_lines_item_id_fkey" FOREIGN KEY (item_id) REFERENCES base_stock_items(id) ON DELETE CASCADE;
alter table public.purchase_lines add constraint "purchase_lines_supplier_reference_id_fkey" FOREIGN KEY (supplier_reference_id) REFERENCES supplier_references(id) ON DELETE SET NULL;
alter table public.purchase_lines add constraint "purchase_lines_item_id_fkey" FOREIGN KEY (item_id) REFERENCES base_stock_items(id) ON DELETE RESTRICT;
alter table public.purchase_lines add constraint "purchase_lines_purchase_id_fkey" FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX base_stock_items_variant_uidx ON public.base_stock_items USING btree (lower(garment_type), lower(supplier), lower(supplier_model), lower(audience), lower(color), lower(size));
CREATE UNIQUE INDEX idx_base_stock_items_barcode_unique ON public.base_stock_items USING btree (barcode) WHERE ((barcode IS NOT NULL) AND (barcode <> ''::text));
CREATE UNIQUE INDEX base_stock_items_internal_sku_uidx ON public.base_stock_items USING btree (internal_sku) WHERE ((internal_sku IS NOT NULL) AND (btrim(internal_sku) <> ''::text));
CREATE UNIQUE INDEX base_stock_items_master_variant_uidx ON public.base_stock_items USING btree (garment_id, (
CASE
    WHEN (lower(btrim(color)) = ANY (ARRAY['blanco'::text, 'blanca'::text, 'white-100'::text])) THEN 'white-100'::text
    WHEN (lower(btrim(color)) = ANY (ARRAY['negro'::text, 'black-200'::text])) THEN 'black-200'::text
    ELSE lower(btrim(color))
END), lower(btrim(size))) WHERE ((active = true) AND (garment_id IS NOT NULL));
CREATE UNIQUE INDEX garments_sku_unique ON public.garments USING btree (sku) WHERE (sku IS NOT NULL);
create sequence public.aihxo_sku_base_seq; grant usage,select on sequence public.aihxo_sku_base_seq to authenticated;
create sequence public.aihxo_item_sku_seq; grant usage,select on sequence public.aihxo_item_sku_seq to authenticated;
create sequence public.aihxo_sku_design_seq; grant usage,select on sequence public.aihxo_sku_design_seq to authenticated;
CREATE OR REPLACE FUNCTION public.aihxo_garment_sku_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.sku is null or btrim(new.sku) = '' then
    new.sku := public.aihxo_next_sku('BASE');
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.aihxo_next_sku(p_kind text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare n bigint; code text;
begin
  if p_kind = 'BASE' then
    loop
      n := nextval('public.aihxo_sku_base_seq');
      code := 'AIHXO-PB-' || lpad(n::text, 5, '0');
      exit when not exists (select 1 from public.garments where sku = code);
    end loop;
  elsif p_kind = 'DIS' then
    loop
      n := nextval('public.aihxo_sku_design_seq');
      code := 'AIHXO-DIS-' || lpad(n::text, 5, '0');
      exit when not exists (select 1 from public.products where sku = code);
    end loop;
  else
    raise exception 'Tipo SKU no permitido: %', p_kind;
  end if;
  return code;
end $function$;
CREATE OR REPLACE FUNCTION public.assign_aihxo_internal_sku()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.internal_sku is null or btrim(new.internal_sku) = '' then
    new.internal_sku := 'AIH-' || lpad(nextval('public.aihxo_item_sku_seq')::text, 6, '0');
  end if;
  return new;
end;
$function$;
CREATE OR REPLACE FUNCTION public.aihxo_product_sku_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.sku is null or btrim(new.sku) = '' then
    new.sku := public.aihxo_next_sku('DIS');
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION public.check_purchase_reference()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.supplier_id is not null and nullif(btrim(new.purchase_number),'') is not null then
 perform pg_advisory_xact_lock(hashtextextended(new.supplier_id::text||lower(btrim(new.purchase_number)),0));
 if exists(select 1 from public.purchases where supplier_id=new.supplier_id and lower(btrim(purchase_number))=lower(btrim(new.purchase_number)) and id<>new.id) then raise exception 'Ya existe una compra con este proveedor y referencia'; end if;
 end if;return new;
end;$function$;
CREATE OR REPLACE FUNCTION public.record_stock_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.stock is distinct from old.stock then
    insert into public.stock_movements(
      product_id,
      movement_type,
      quantity,
      previous_stock,
      new_stock,
      reason,
      created_by
    )
    values(
      new.id,
      case when new.stock > old.stock then 'Entrada' else 'Salida' end,
      new.stock - old.stock,
      old.stock,
      new.stock,
      case when new.stock > old.stock then 'Entrada manual desde Productos' else 'Salida manual desde Productos' end,
      auth.jwt() ->> 'email'
    );
  end if;
  return new;
end;
$function$;
create trigger trg_assign_aihxo_internal_sku before insert on public.base_stock_items for each row execute function public.assign_aihxo_internal_sku();
create trigger trg_aihxo_garment_sku before insert on public.garments for each row execute function public.aihxo_garment_sku_trigger();
create trigger trg_aihxo_product_sku before insert on public.products for each row execute function public.aihxo_product_sku_trigger();
create trigger trg_products_stock_movement after update on public.products for each row execute function public.record_stock_movement();
create trigger check_purchase_reference before insert or update on public.purchases for each row execute function public.check_purchase_reference();
grant DELETE on table public.base_stock_items to authenticated;
grant INSERT on table public.base_stock_items to authenticated;
grant SELECT on table public.base_stock_items to authenticated;
grant UPDATE on table public.base_stock_items to authenticated;
grant INSERT on table public.base_stock_movements to authenticated;
grant SELECT on table public.base_stock_movements to authenticated;
grant DELETE on table public.customers to anon;
grant INSERT on table public.customers to anon;
grant REFERENCES on table public.customers to anon;
grant SELECT on table public.customers to anon;
grant TRIGGER on table public.customers to anon;
grant TRUNCATE on table public.customers to anon;
grant UPDATE on table public.customers to anon;
grant DELETE on table public.customers to authenticated;
grant INSERT on table public.customers to authenticated;
grant REFERENCES on table public.customers to authenticated;
grant SELECT on table public.customers to authenticated;
grant TRIGGER on table public.customers to authenticated;
grant TRUNCATE on table public.customers to authenticated;
grant UPDATE on table public.customers to authenticated;
grant DELETE on table public.garments to anon;
grant INSERT on table public.garments to anon;
grant REFERENCES on table public.garments to anon;
grant SELECT on table public.garments to anon;
grant TRIGGER on table public.garments to anon;
grant TRUNCATE on table public.garments to anon;
grant UPDATE on table public.garments to anon;
grant DELETE on table public.garments to authenticated;
grant INSERT on table public.garments to authenticated;
grant REFERENCES on table public.garments to authenticated;
grant SELECT on table public.garments to authenticated;
grant TRIGGER on table public.garments to authenticated;
grant TRUNCATE on table public.garments to authenticated;
grant UPDATE on table public.garments to authenticated;
grant DELETE on table public.inventory_cycle_lines to anon;
grant INSERT on table public.inventory_cycle_lines to anon;
grant REFERENCES on table public.inventory_cycle_lines to anon;
grant SELECT on table public.inventory_cycle_lines to anon;
grant TRIGGER on table public.inventory_cycle_lines to anon;
grant TRUNCATE on table public.inventory_cycle_lines to anon;
grant UPDATE on table public.inventory_cycle_lines to anon;
grant DELETE on table public.inventory_cycle_lines to authenticated;
grant INSERT on table public.inventory_cycle_lines to authenticated;
grant REFERENCES on table public.inventory_cycle_lines to authenticated;
grant SELECT on table public.inventory_cycle_lines to authenticated;
grant TRIGGER on table public.inventory_cycle_lines to authenticated;
grant TRUNCATE on table public.inventory_cycle_lines to authenticated;
grant UPDATE on table public.inventory_cycle_lines to authenticated;
grant DELETE on table public.inventory_cycles to anon;
grant INSERT on table public.inventory_cycles to anon;
grant REFERENCES on table public.inventory_cycles to anon;
grant SELECT on table public.inventory_cycles to anon;
grant TRIGGER on table public.inventory_cycles to anon;
grant TRUNCATE on table public.inventory_cycles to anon;
grant UPDATE on table public.inventory_cycles to anon;
grant DELETE on table public.inventory_cycles to authenticated;
grant INSERT on table public.inventory_cycles to authenticated;
grant REFERENCES on table public.inventory_cycles to authenticated;
grant SELECT on table public.inventory_cycles to authenticated;
grant TRIGGER on table public.inventory_cycles to authenticated;
grant TRUNCATE on table public.inventory_cycles to authenticated;
grant UPDATE on table public.inventory_cycles to authenticated;
grant DELETE on table public.orders to anon;
grant INSERT on table public.orders to anon;
grant REFERENCES on table public.orders to anon;
grant SELECT on table public.orders to anon;
grant TRIGGER on table public.orders to anon;
grant TRUNCATE on table public.orders to anon;
grant UPDATE on table public.orders to anon;
grant DELETE on table public.orders to authenticated;
grant INSERT on table public.orders to authenticated;
grant REFERENCES on table public.orders to authenticated;
grant SELECT on table public.orders to authenticated;
grant TRIGGER on table public.orders to authenticated;
grant TRUNCATE on table public.orders to authenticated;
grant UPDATE on table public.orders to authenticated;
grant DELETE on table public.products to anon;
grant INSERT on table public.products to anon;
grant REFERENCES on table public.products to anon;
grant SELECT on table public.products to anon;
grant TRIGGER on table public.products to anon;
grant TRUNCATE on table public.products to anon;
grant UPDATE on table public.products to anon;
grant DELETE on table public.products to authenticated;
grant INSERT on table public.products to authenticated;
grant REFERENCES on table public.products to authenticated;
grant SELECT on table public.products to authenticated;
grant TRIGGER on table public.products to authenticated;
grant TRUNCATE on table public.products to authenticated;
grant UPDATE on table public.products to authenticated;
grant DELETE on table public.purchase_lines to anon;
grant INSERT on table public.purchase_lines to anon;
grant REFERENCES on table public.purchase_lines to anon;
grant SELECT on table public.purchase_lines to anon;
grant TRIGGER on table public.purchase_lines to anon;
grant TRUNCATE on table public.purchase_lines to anon;
grant UPDATE on table public.purchase_lines to anon;
grant DELETE on table public.purchase_lines to authenticated;
grant INSERT on table public.purchase_lines to authenticated;
grant REFERENCES on table public.purchase_lines to authenticated;
grant SELECT on table public.purchase_lines to authenticated;
grant TRIGGER on table public.purchase_lines to authenticated;
grant TRUNCATE on table public.purchase_lines to authenticated;
grant UPDATE on table public.purchase_lines to authenticated;
grant DELETE on table public.purchases to anon;
grant INSERT on table public.purchases to anon;
grant REFERENCES on table public.purchases to anon;
grant SELECT on table public.purchases to anon;
grant TRIGGER on table public.purchases to anon;
grant TRUNCATE on table public.purchases to anon;
grant UPDATE on table public.purchases to anon;
grant DELETE on table public.purchases to authenticated;
grant INSERT on table public.purchases to authenticated;
grant REFERENCES on table public.purchases to authenticated;
grant SELECT on table public.purchases to authenticated;
grant TRIGGER on table public.purchases to authenticated;
grant TRUNCATE on table public.purchases to authenticated;
grant UPDATE on table public.purchases to authenticated;
alter table public.base_stock_items enable row level security;
alter table public.base_stock_movements enable row level security;
alter table public.customers enable row level security;
alter table public.garments enable row level security;
alter table public.inventory_cycle_lines enable row level security;
alter table public.inventory_cycles enable row level security;
alter table public.orders enable row level security;
alter table public.products enable row level security;
alter table public.purchase_lines enable row level security;
alter table public.purchases enable row level security;
create policy "AIHXO admin deletes base stock" on public.base_stock_items for DELETE to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) ;
create policy "AIHXO admin inserts base stock" on public.base_stock_items for INSERT to authenticated  with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "AIHXO admin reads base stock" on public.base_stock_items for SELECT to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) ;
create policy "AIHXO admin updates base stock" on public.base_stock_items for UPDATE to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "AIHXO admin inserts base movements" on public.base_stock_movements for INSERT to authenticated  with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "AIHXO admin reads base movements" on public.base_stock_movements for SELECT to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) ;
create policy "aihxo admins customers" on public.customers for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "AIHXO admins can manage garments" on public.garments for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "public read active garments" on public.garments for SELECT to anon using ((active = true)) ;
create policy "admins inventory cycle lines" on public.inventory_cycle_lines for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "admins inventory cycles" on public.inventory_cycles for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "aihxo admins orders" on public.orders for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "aihxo admins products" on public.products for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "public read products" on public.products for SELECT to anon using (true) ;
create policy "admins purchase lines" on public.purchase_lines for ALL to authenticated using ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check ((lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text)) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
create policy "aihxo_admin_purchases" on public.purchases for ALL to authenticated using (((auth.jwt() ->> 'email'::text) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text]))) with check (((auth.jwt() ->> 'email'::text) = ANY (ARRAY['admin@example.invalid'::text, 'admin@example.invalid'::text])));
