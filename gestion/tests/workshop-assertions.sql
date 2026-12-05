\set ON_ERROR_STOP on
begin;
insert into public.custom_order_items(id,order_id,quantity,base_stock_item_id) values('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002',3,'00000000-0000-0000-0000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000099',true);
select set_config('request.jwt.claim.email','test@example.invalid',true);
do $$
declare m uuid; p uuid; line uuid; q numeric;
begin
 if public.workshop_allocate_order_line('00000000-0000-0000-0000-000000000004')<>'Asignado' then raise exception 'allocation'; end if;
 if public.workshop_allocate_order_line('00000000-0000-0000-0000-000000000004')<>'Ya asignado' then raise exception 'duplicate allocation'; end if;
 if (select quantity from public.base_stock_items where id='00000000-0000-0000-0000-000000000001')<>7 then raise exception 'stock should be 7'; end if;
 perform public.workshop_return_order_line('00000000-0000-0000-0000-000000000004','Test');
 perform public.workshop_return_order_line('00000000-0000-0000-0000-000000000004','Test');
 if (select quantity from public.base_stock_items where id='00000000-0000-0000-0000-000000000001')<>10 then raise exception 'stock should be 10'; end if;
 insert into public.workshop_materials(sku,name,family,unit) values('TEST','Vinilo','Vinilo','cm2') returning id into m;
 insert into public.workshop_purchase_material_lines(purchase_id,material_id,invoice_line_ref,ordered_quantity) values('00000000-0000-0000-0000-000000000003',m,'1',1000) returning id into line;
 perform public.workshop_receive_material_line(line);
 perform public.workshop_receive_material_line(line);
 p:=public.workshop_register_piece(m,'Rollo',20,50);
 perform public.workshop_record_cut(p,null,10,20);
 select quantity into q from public.workshop_material_balances where id=m;
 if q<>800 then raise exception 'stock should be 800, got %',q; end if;
 if (select sum(width_cm*length_cm) from public.workshop_material_pieces where material_id=m and active)<>800 then raise exception 'retal area'; end if;
 begin
  update public.workshop_material_pieces set active=false where material_id=m;
  raise exception 'direct write unexpectedly allowed';
 exception when insufficient_privilege then null;
 end;
 perform public.workshop_import_line_status('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000005',now(),'En curso','Pendiente','{}');
 if public.workshop_import_line_status('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000005',now()-interval '1 day','Pendiente','Pendiente','{}')<>'Estado igual o más reciente ya importado' then raise exception 'stale state'; end if;
end $$;
rollback;
