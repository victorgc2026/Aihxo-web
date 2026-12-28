-- AIHXO Gestión v2: migración aditiva; probar antes de desplegar.
BEGIN;
CREATE OR REPLACE FUNCTION public.quick_order_article(p_family text, p_manufacturer text, p_model text, p_size text, p_color text, p_cost numeric, p_garment_id uuid DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare g public.garments%rowtype; s public.base_stock_items%rowtype;
begin
 if auth.uid() is null then raise exception 'Sesión requerida'; end if;
 if nullif(btrim(p_family),'') is null or nullif(btrim(p_manufacturer),'') is null or nullif(btrim(p_model),'') is null or nullif(btrim(p_size),'') is null or nullif(btrim(p_color),'') is null or p_cost is null or p_cost<0 or p_cost::text in ('NaN','Infinity','-Infinity') then raise exception 'Completa familia, proveedor o marca, modelo, variante, color y coste'; end if;
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(p_family)||'|'||btrim(p_manufacturer)||'|'||btrim(p_model)),0));
 select * into g from public.garments where (p_garment_id is not null and id=p_garment_id) or (p_garment_id is null and lower(btrim(coalesce(garment_type,'Camiseta')))=lower(btrim(p_family)) and lower(btrim(manufacturer))=lower(btrim(p_manufacturer)) and lower(btrim(model))=lower(btrim(p_model))) order by created_at limit 1;
 if not found then
 if p_garment_id is not null then raise exception 'Referencia base no encontrada'; end if;
 insert into public.garments(manufacturer,model,garment_type,audience,sizes,colors) values(btrim(p_manufacturer),btrim(p_model),btrim(p_family),'Unisex',jsonb_build_array(btrim(p_size)),jsonb_build_array(btrim(p_color))) returning * into g;
 else
 update public.garments set sizes=case when sizes @> jsonb_build_array(btrim(p_size)) then sizes else sizes||jsonb_build_array(btrim(p_size)) end, colors=case when colors @> jsonb_build_array(btrim(p_color)) then colors else colors||jsonb_build_array(btrim(p_color)) end where id=g.id;
 end if;
 select * into s from public.base_stock_items
 where lower(btrim(size))=lower(btrim(p_size))
 and (case when lower(btrim(color)) in ('blanco','blanca','white-100') then 'white-100' when lower(btrim(color)) in ('negro','black-200') then 'black-200' else lower(btrim(color)) end)=(case when lower(btrim(p_color)) in ('blanco','blanca','white-100') then 'white-100' when lower(btrim(p_color)) in ('negro','black-200') then 'black-200' else lower(btrim(p_color)) end)
 and (garment_id=g.id or (garment_id is null and lower(btrim(garment_type))=lower(btrim(coalesce(g.garment_type,'Camiseta'))) and lower(btrim(supplier))=lower(btrim(g.manufacturer)) and lower(btrim(supplier_model))=lower(btrim(g.model)) and lower(btrim(audience))=lower(btrim(coalesce(g.audience,'Unisex')))))
 order by active desc,case when garment_id=g.id then 0 else 1 end,created_at limit 1;
 if not found then
 insert into public.base_stock_items(garment_id,garment_type,supplier,supplier_model,audience,size,color,unit_cost,quantity) values(g.id,coalesce(g.garment_type,'Camiseta'),g.manufacturer,g.model,coalesce(g.audience,'Unisex'),btrim(p_size),btrim(p_color),p_cost,0) returning * into s;
 end if;
 if not s.active or s.lifecycle_status<>'active' then raise exception 'La referencia existe pero está bloqueada o descatalogada'; end if;
 return to_jsonb(s);
end;$function$;

CREATE OR REPLACE FUNCTION public.create_order_multiproduct(p_request_id uuid, p_order jsonb, p_lines jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 o public.orders%rowtype; c public.customers%rowtype; s public.base_stock_items%rowtype; p public.products%rowtype;
 l jsonb; lines jsonb := '[]'; typ text := p_order->>'order_type'; q integer; price numeric;
 total_qty integer := 0; subtotal numeric := 0; garment numeric := 0; catalog_cost numeric := 0;
 ship numeric := coalesce((p_order->>'shipping')::numeric,0); extra numeric; all_alloc boolean := true;
 allocated boolean; allocated_qty integer; available_qty integer; number_next bigint; source text := coalesce(p_order->>'design_source','aihxo');
begin
 if auth.uid() is null then raise exception 'Sesión requerida'; end if;
 if p_request_id is null or typ not in ('personalizado','diseno_aihxo','catalogo') or typ is null then raise exception 'Pedido no válido'; end if;
 if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'Añade entre 1 y 100 líneas'; end if;
 -- Serializes numbering and retries; stock rows are locked against receipts as well.
 perform pg_advisory_xact_lock(62418002);
 select * into o from public.orders where id=p_request_id;
 if found then return to_jsonb(o); end if;
 if ship < 0 or ship::text in ('NaN','Infinity','-Infinity') then raise exception 'Envío no válido'; end if;
 if nullif(btrim(p_order->>'customer_name'),'') is null then raise exception 'Indica el cliente'; end if;
 if nullif(p_order->>'customer_id','') is not null then
   select * into c from public.customers where id=(p_order->>'customer_id')::uuid;
   if not found then raise exception 'Cliente no encontrado'; end if;
 else
   insert into public.customers(name,contact) values(btrim(p_order->>'customer_name'),nullif(btrim(p_order->>'contact'),'')) returning * into c;
 end if;
 -- Consistent stock lock order for orders spanning several variants.
 perform id from public.base_stock_items where id in (select (x->>'item_id')::uuid from jsonb_array_elements(p_lines) x where nullif(x->>'item_id','') is not null) order by id for update;
 perform id from public.products where id in (select (x->>'product_id')::uuid from jsonb_array_elements(p_lines) x where nullif(x->>'product_id','') is not null) order by id for update;
 for l in select * from jsonb_array_elements(p_lines) loop
   if coalesce((l->>'quantity')::numeric,0) <> trunc(coalesce((l->>'quantity')::numeric,0)) then raise exception 'La cantidad debe ser entera'; end if;
   q := (l->>'quantity')::integer; price := (l->>'unit_price')::numeric;
   if q is null or q<=0 or price is null or price<0 or price::text in ('NaN','Infinity','-Infinity') then raise exception 'Cantidad o precio no válido'; end if;
   s := null; p := null; allocated := true; allocated_qty:=q;
   if typ in ('catalogo','diseno_aihxo') then
     select * into p from public.products where id=(l->>'product_id')::uuid;
     if not found then raise exception 'Producto no encontrado'; end if;
   end if;
   if typ='catalogo' then
     if coalesce(p.stock,0)<q then raise exception 'Stock insuficiente: %',p.model; end if;
     update public.products set stock=stock-q where id=p.id;
     catalog_cost := catalog_cost + q*(coalesce(p.garment_cost,0)+coalesce(p.dtf_cost,0)+coalesce(p.extras_cost,0));
   else
     select * into s from public.base_stock_items where id=(l->>'item_id')::uuid;
     if not found then raise exception 'Selecciona el artículo base de cada línea'; end if;
     if not s.active or s.lifecycle_status<>'active' then raise exception 'Artículo no disponible: %',s.supplier_model; end if;
     available_qty:=greatest(0,s.quantity-coalesce(s.reserved_quantity,0));
     allocated_qty:=least(q,available_qty);
     allocated:=allocated_qty=q;
     if allocated_qty>0 then
       update public.base_stock_items set quantity=quantity-allocated_qty,updated_at=now() where id=s.id;
       insert into public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
       values(s.id,'salida',-allocated_qty,s.quantity,s.quantity-allocated_qty,'Reserva pedido '||p_request_id::text);
     end if;
     garment := garment + q*s.unit_cost;
   end if;
   all_alloc := all_alloc and allocated;
   total_qty := total_qty+q; subtotal := subtotal+q*price;
   lines := lines || jsonb_build_array(jsonb_build_object('item_id',s.id,'product_id',p.id,'model',coalesce(s.supplier_model,p.model),'size',coalesce(s.size,p.size),'color',coalesce(s.color,p.color),'quantity',q,'unit_price',price,'unit_cost',coalesce(s.unit_cost,p.garment_cost,0),'allocated',allocated,'allocated_quantity',allocated_qty,'family',coalesce(s.garment_type,p.category),'technique',nullif(btrim(l->>'technique'),''),'personalization',nullif(btrim(l->>'personalization'),''),'allocated_cost',case when typ='catalogo' then 0 else allocated_qty*coalesce(s.unit_cost,0) end));
 end loop;
 select coalesce(max(substring(order_number from '^AIHXO-([0-9]+)$')::bigint),0)+1 into number_next from public.orders;
 extra := coalesce((p_order#>>'{estimated_costs,dtf}')::numeric,0)+coalesce((p_order#>>'{estimated_costs,packaging}')::numeric,0)+coalesce((p_order#>>'{estimated_costs,transport}')::numeric,0)+coalesce((p_order#>>'{estimated_costs,extras}')::numeric,0);
 if exists(select 1 from jsonb_each_text(coalesce(p_order->'estimated_costs','{}')) x where x.value::numeric<0 or x.value::numeric::text in ('NaN','Infinity','-Infinity')) then raise exception 'Costes no válidos'; end if;
 insert into public.orders(id,order_number,customer_id,customer_name,contact,order_type,product_id,product_name,size,color,design,quantity,unit_price,shipping,total,product_cost,base_stock_item_id,base_stock_quantity,base_stock_allocated,base_stock_waiting_since,base_stock_allocated_at,production_status,design_approval_status,design_source,customer_file_final,ai_design_allowed,order_lines,print_zones,estimated_costs,garment_actual_cost)
 values(p_request_id,'AIHXO-'||lpad(number_next::text,greatest(4,length(number_next::text)),'0'),c.id,c.name,coalesce(nullif(p_order->>'contact',''),c.contact),typ,
 case when jsonb_array_length(lines)=1 then (lines->0->>'product_id')::uuid else null end,
 case when typ='personalizado' then (select string_agg(distinct coalesce(x->>'family','Artículo')||' · '||coalesce(x->>'model','Personalizado'),', ') from jsonb_array_elements(lines) x) when jsonb_array_length(lines)=1 then p.model else 'Pedido con varios artículos' end,
 (select string_agg(distinct x->>'size',', ') from jsonb_array_elements(lines) x),
 (select string_agg(distinct x->>'color',', ') from jsonb_array_elements(lines) x),p_order->>'design',total_qty,subtotal/total_qty,ship,subtotal+ship,
 case when typ='catalogo' then catalog_cost+extra else garment+extra end,
 null, -- multiproducto: las referencias viven en order_lines, incluso si hay una sola
 case when typ='catalogo' then 0 else total_qty end,all_alloc,case when not all_alloc then now() end,case when all_alloc then now() end,
 case when all_alloc then 'Pendiente' else 'Pendiente llegada' end,case when typ='personalizado' then 'Pendiente cliente' else 'No aplica' end,
 source,source='customer_final',source<>'customer_final',lines,coalesce(p_order->'print_zones','[]'),coalesce(p_order->'estimated_costs','{}')||jsonb_build_object('garment',garment),case when all_alloc then garment else 0 end) returning * into o;
 return to_jsonb(o);
end;
$function$;

CREATE OR REPLACE FUNCTION public.receive_stock_batch(p_items jsonb, p_purchase_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  rec jsonb;
  wait_order record;
  multi_order record;
  line_value jsonb;
  revised_lines jsonb;
  fully_allocated boolean;
  v_remaining integer;
  v_id uuid;
  v_qty integer;
  v_barcode text;
  v_prev integer;
  v_next integer;
  v_before_alloc integer;
  v_needed integer;
  v_have integer;
  v_take integer;
  v_unit_cost numeric;
  v_reason text;
  v_count integer := 0;
  v_allocated integer := 0;
  v_cycle uuid;
  v_total_lines integer;
  v_complete_lines integer;
begin
  if auth.uid() is null then raise exception 'Sesión requerida'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'p_items must be a JSON array';
  end if;

  select id into v_cycle from public.inventory_cycles where status='active' order by started_at desc limit 1;

  if p_purchase_id is not null then
    perform id from public.purchases where id=p_purchase_id for update;
    if not found then raise exception 'Compra no encontrada'; end if;
  end if;
  perform id from public.base_stock_items where id in (select (x->>'item_id')::uuid from jsonb_array_elements(p_items) x) order by id for update;
  for rec in select * from jsonb_array_elements(p_items) order by value->>'item_id'
  loop
    v_id := (rec->>'item_id')::uuid;
    if coalesce((rec->>'qty')::numeric,0)<=0 or (rec->>'qty')::numeric <> trunc((rec->>'qty')::numeric) then raise exception 'Cantidad de recepción no válida'; end if;
    v_qty := (rec->>'qty')::integer;
    if p_purchase_id is not null then
      select greatest(0,ordered_quantity-received_quantity) into v_remaining from public.purchase_lines where purchase_id=p_purchase_id and item_id=v_id for update;
      if not found then raise exception 'La prenda no pertenece a esta compra'; end if;
      if v_qty>v_remaining then raise exception 'La recepción supera las unidades pendientes; actualiza la compra'; end if;
    end if;
    v_barcode := nullif(btrim(rec->>'barcode'), '');

    select quantity,unit_cost into v_prev,v_unit_cost from public.base_stock_items where id=v_id for update;
    if not found then raise exception 'Stock item not found: %', v_id; end if;
    if p_purchase_id is not null then select coalesce(nullif(unit_cost,0),v_unit_cost) into v_unit_cost from public.purchase_lines where purchase_id=p_purchase_id and item_id=v_id; end if;

    v_next := coalesce(v_prev,0)+v_qty;

    update public.base_stock_items
    set quantity=v_next,
        barcode=case when (barcode is null or barcode='') and v_barcode is not null then v_barcode else barcode end,
        updated_at=now()
    where id=v_id;

    v_reason := 'Recepción proveedor por lote' ||
      case when p_purchase_id is not null then ' · compra '||p_purchase_id::text else '' end ||
      case when v_barcode is not null then ' · código '||v_barcode else '' end;

    insert into public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
    values(v_id,'entrada',v_qty,v_prev,v_next,v_reason);

    if p_purchase_id is not null then
      insert into public.purchase_lines(purchase_id,item_id,ordered_quantity,received_quantity,unit_cost)
      values(p_purchase_id,v_id,0,v_qty,0)
      on conflict(purchase_id,item_id) do update
      set received_quantity=public.purchase_lines.received_quantity + excluded.received_quantity,
          updated_at=now();
    end if;

    for wait_order in
      select id, order_number, greatest(1,coalesce(nullif(base_stock_quantity,0),quantity,1)) as needed
      from public.orders
      where base_stock_item_id=v_id
        and coalesce(base_stock_allocated,false)=false
        and lower(coalesce(production_status,''))='pendiente llegada'
        and lower(btrim(coalesce(status,''))) not in ('cancelado','entregado')
      order by coalesce(base_stock_waiting_since,created_at), created_at
      for update
    loop
      v_needed := wait_order.needed;
      exit when v_next < v_needed;

      v_before_alloc := v_next;
      v_next := v_next - v_needed;

      update public.base_stock_items
      set quantity=v_next, updated_at=now()
      where id=v_id;

      insert into public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
      values(v_id,'salida',-v_needed,v_before_alloc,v_next,'Asignación automática · pedido '||coalesce(wait_order.order_number,wait_order.id::text)||' tras recepción');

      update public.orders
      set order_lines=case when jsonb_array_length(order_lines)=1 then jsonb_set(order_lines,'{0,allocated}','true') else order_lines end,
          base_stock_allocated=true,
          base_stock_allocated_at=now(),
          base_stock_waiting_since=null,
          production_status='Pendiente',
          production_updated_at=now()
      where id=wait_order.id;

      v_allocated := v_allocated + 1;
    end loop;

    -- Multi-variant orders reserve each received line; production waits for all lines.
    for multi_order in
      select id,order_number,order_lines from public.orders
      where base_stock_item_id is null and base_stock_allocated=false
        and lower(status) not in ('cancelado','entregado')
        and exists(select 1 from jsonb_array_elements(order_lines) x where x->>'item_id'=v_id::text and (x->>'allocated')::boolean=false)
      order by coalesce(base_stock_waiting_since,created_at),created_at for update
    loop
      revised_lines := '[]'; fully_allocated := true;
      for line_value in select * from jsonb_array_elements(multi_order.order_lines) loop
        if line_value->>'item_id'=v_id::text and (line_value->>'allocated')::boolean=false then
          v_needed := (line_value->>'quantity')::integer;
          v_have := coalesce((line_value->>'allocated_quantity')::integer,0);
          v_take := case when line_value ? 'allocated_quantity'
            then least(v_needed-v_have,greatest(0,v_next-(select reserved_quantity from public.base_stock_items where id=v_id)))
            when v_next>=v_needed then v_needed else 0 end;
          if v_take>0 then
            v_before_alloc:=v_next; v_next:=v_next-v_take;
            update public.base_stock_items set quantity=v_next,updated_at=now() where id=v_id;
            insert into public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
            values(v_id,'salida',-v_take,v_before_alloc,v_next,'Asignación automática · pedido '||multi_order.order_number);
            if line_value ? 'allocated_quantity' then
              line_value:=jsonb_set(line_value,'{allocated_quantity}',to_jsonb(v_have+v_take));
              line_value:=jsonb_set(line_value,'{allocated_cost}',to_jsonb(coalesce((line_value->>'allocated_cost')::numeric,0)+v_take*v_unit_cost));
            end if;
            line_value:=jsonb_set(line_value,'{allocated}',to_jsonb(v_have+v_take>=v_needed));
          end if;
        end if;
        fully_allocated:=fully_allocated and coalesce((line_value->>'allocated')::boolean,false);
        revised_lines:=revised_lines||jsonb_build_array(line_value);
      end loop;
      update public.orders set order_lines=revised_lines,base_stock_allocated=fully_allocated,
        base_stock_allocated_at=case when fully_allocated then now() else null end,
        base_stock_waiting_since=case when fully_allocated then null else base_stock_waiting_since end,
        production_status=case when fully_allocated then 'Pendiente' else 'Pendiente llegada' end,
        garment_actual_cost=case when fully_allocated and exists(select 1 from jsonb_array_elements(revised_lines) x where x ? 'allocated_quantity') then (select coalesce(sum((x->>'allocated_cost')::numeric),0) from jsonb_array_elements(revised_lines) x) else garment_actual_cost end,
        production_updated_at=now() where id=multi_order.id;
      if fully_allocated then v_allocated:=v_allocated+1; end if;
    end loop;

    if v_cycle is not null then
      update public.inventory_cycle_lines
      set counted_quantity=v_next, counted_at=now()
      where cycle_id=v_cycle and item_id=v_id;
    end if;

    v_count := v_count+1;
  end loop;

  if p_purchase_id is not null then
    select count(*) into v_total_lines from public.purchase_lines where purchase_id=p_purchase_id;
    select count(*) into v_complete_lines from public.purchase_lines where purchase_id=p_purchase_id and received_quantity >= ordered_quantity and ordered_quantity > 0;

    update public.purchases
    set status = case
      when v_total_lines > 0 and v_complete_lines = v_total_lines then 'Recibido'
      when exists(select 1 from public.purchase_lines where purchase_id=p_purchase_id and received_quantity > 0) then 'Parcial'
      else status
    end
    where id=p_purchase_id;
  end if;

  return jsonb_build_object('ok',true,'lines',v_count,'orders_allocated',v_allocated,'inventory_cycle_id',v_cycle);
end;
$function$;

REVOKE EXECUTE ON FUNCTION public.quick_order_article(text,text,text,text,text,numeric,uuid), public.create_order_multiproduct(uuid,jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.quick_order_article(text,text,text,text,text,numeric,uuid), public.create_order_multiproduct(uuid,jsonb,jsonb) TO authenticated;
-- Reasignación de existencias registradas mediante ajuste manual (sin simular una entrada).
CREATE OR REPLACE FUNCTION public.regularize_multiproduct_stock()
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE st record; ord record; line jsonb; revised jsonb; take integer; have integer; need integer;
  remaining integer; completed boolean; assigned integer:=0; ready integer:=0;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sesión requerida'; END IF;
  FOR st IN SELECT * FROM public.base_stock_items b
    WHERE b.active AND b.lifecycle_status='active' AND b.quantity>b.reserved_quantity
    AND EXISTS (SELECT 1 FROM public.orders o CROSS JOIN LATERAL jsonb_array_elements(o.order_lines) l
      WHERE NOT o.base_stock_allocated AND lower(o.status) NOT IN ('cancelado','entregado','enviado')
        AND l ? 'allocated_quantity' AND l->>'item_id'=b.id::text AND NOT coalesce((l->>'allocated')::boolean,false))
    ORDER BY b.id FOR UPDATE
  LOOP
    remaining:=st.quantity;
    FOR ord IN SELECT o.id,o.order_number,o.order_lines FROM public.orders o
      WHERE NOT o.base_stock_allocated AND lower(o.status) NOT IN ('cancelado','entregado','enviado')
        AND EXISTS(SELECT 1 FROM jsonb_array_elements(o.order_lines) l WHERE l ? 'allocated_quantity'
          AND l->>'item_id'=st.id::text AND NOT coalesce((l->>'allocated')::boolean,false))
      ORDER BY coalesce(o.base_stock_waiting_since,o.created_at),o.id FOR UPDATE
    LOOP
      revised:='[]';completed:=true;
      FOR line IN SELECT * FROM jsonb_array_elements(ord.order_lines) LOOP
        IF line ? 'allocated_quantity' AND line->>'item_id'=st.id::text THEN
          have:=coalesce((line->>'allocated_quantity')::integer,0);
          need:=(line->>'quantity')::integer;
          take:=least(greatest(0,need-have),greatest(0,remaining-st.reserved_quantity));
          IF take>0 THEN
            UPDATE public.base_stock_items SET quantity=remaining-take,updated_at=now() WHERE id=st.id;
            INSERT INTO public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
              VALUES(st.id,'salida',-take,remaining,remaining-take,'Regularización · pedido '||ord.order_number);
            remaining:=remaining-take; assigned:=assigned+take;
            line:=jsonb_set(line,'{allocated_quantity}',to_jsonb(have+take));
            line:=jsonb_set(line,'{allocated_cost}',to_jsonb(coalesce((line->>'allocated_cost')::numeric,0)+take*st.unit_cost));
            line:=jsonb_set(line,'{allocated}',to_jsonb(have+take>=need));
          END IF;
        END IF;
        completed:=completed AND coalesce((line->>'allocated')::boolean,false);
        revised:=revised||jsonb_build_array(line);
      END LOOP;
      UPDATE public.orders SET order_lines=revised,base_stock_allocated=completed,
        base_stock_waiting_since=CASE WHEN completed THEN NULL ELSE base_stock_waiting_since END,
        base_stock_allocated_at=CASE WHEN completed THEN now() ELSE NULL END,
        production_status=CASE WHEN completed THEN 'Pendiente' ELSE 'Pendiente llegada' END,
        garment_actual_cost=CASE WHEN completed THEN (SELECT coalesce(sum((l->>'allocated_cost')::numeric),0) FROM jsonb_array_elements(revised) l) ELSE garment_actual_cost END,
        production_updated_at=now() WHERE id=ord.id;
      IF completed THEN ready:=ready+1; END IF;
    END LOOP;
  END LOOP;
  RETURN jsonb_build_object('assigned',assigned,'orders_ready',ready);
END $$;
REVOKE EXECUTE ON FUNCTION public.regularize_multiproduct_stock() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.regularize_multiproduct_stock() TO authenticated;

-- Protege los encargos v2; al cancelar antes de comenzar se libera la reserva.
-- Después de iniciar producción no se devuelve automáticamente material posiblemente consumido.
CREATE OR REPLACE FUNCTION public.guard_multiproduct_order()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE line jsonb; revised jsonb:='[]'; qty integer; prev integer; item uuid;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(OLD.order_lines) l WHERE l ? 'allocated_quantity' AND l->>'item_id' IS NOT NULL) THEN RETURN NEW; END IF;
  IF lower(OLD.status)='cancelado' AND lower(NEW.status)<>'cancelado' THEN
    RAISE EXCEPTION 'Crea un nuevo pedido para reactivar un encargo cancelado';
  END IF;
  IF lower(NEW.status)='cancelado' AND lower(OLD.status)<>'cancelado'
     AND lower(OLD.production_status) IN ('pendiente llegada','pendiente','diseño','dtf','lista para planchar')
     AND lower(OLD.status) NOT IN ('en producción','en produccion','terminado','preparado','enviado','entregado') THEN
    PERFORM id FROM public.base_stock_items WHERE id IN (SELECT (l->>'item_id')::uuid FROM jsonb_array_elements(OLD.order_lines) l WHERE l->>'item_id' IS NOT NULL) ORDER BY id FOR UPDATE;
    FOR line IN SELECT * FROM jsonb_array_elements(OLD.order_lines) LOOP
      qty:=coalesce((line->>'allocated_quantity')::integer,0);item:=(line->>'item_id')::uuid;
      IF item IS NOT NULL AND qty>0 THEN
        SELECT quantity INTO prev FROM public.base_stock_items WHERE id=item FOR UPDATE;
        UPDATE public.base_stock_items SET quantity=quantity+qty,updated_at=now() WHERE id=item;
        INSERT INTO public.base_stock_movements(item_id,movement_type,quantity_delta,previous_quantity,new_quantity,reason)
          VALUES(item,'entrada',qty,prev,prev+qty,'Cancelación · pedido '||OLD.order_number);
        line:=jsonb_set(jsonb_set(jsonb_set(line,'{allocated_quantity}','0'),'{allocated_cost}','0'),'{allocated}','false');
      END IF;
      revised:=revised||jsonb_build_array(line);
    END LOOP;
    NEW.order_lines:=revised;NEW.base_stock_allocated:=false;NEW.base_stock_allocated_at:=NULL;NEW.base_stock_waiting_since:=NULL;
  END IF;
  IF lower(NEW.status)<>'cancelado' AND NOT NEW.base_stock_allocated
     AND (lower(NEW.status) IN ('en producción','terminado','preparado','enviado','entregado') OR lower(NEW.production_status) IN ('en producción','terminado','lista para planchar','enviado','entregado'))
    THEN RAISE EXCEPTION 'Asigna todo el material antes de empezar producción o entregar'; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_multiproduct_order() FROM PUBLIC, anon;
DROP TRIGGER IF EXISTS guard_multiproduct_order ON public.orders;
CREATE TRIGGER guard_multiproduct_order BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_multiproduct_order();

COMMIT;
