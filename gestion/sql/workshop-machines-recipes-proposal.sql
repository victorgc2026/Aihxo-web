-- AIHXO Gestión 2: proposed installation after staging tests.
begin;
create table public.workshop_machines (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name))>0),
 model text not null default '',
 serial_number text,
 purchased_on date,
 warranty_until date,
 status text not null default 'Operativa' check(status in ('Operativa','Mantenimiento','Fuera de servicio')),
 accessories text not null default '',
 notes text not null default '',
 created_at timestamptz not null default now()
);
create table public.workshop_machine_events (
 id uuid primary key default gen_random_uuid(),
 machine_id uuid not null references public.workshop_machines(id),
 event_date date not null default current_date,
 kind text not null check(kind in ('Mantenimiento','Incidencia','Cambio de accesorio','Revisión')),
 notes text not null check(length(trim(notes))>0),
 next_review date,
 created_at timestamptz not null default now()
);
create table public.workshop_recipes (
 id uuid primary key default gen_random_uuid(),
 base_item_id uuid references public.base_stock_items(id),
 mug_model_id uuid references public.mug_models(id),
 name text not null check(length(trim(name))>0),
 technique text not null check(technique in ('Sublimación','DTF','Vinilo textil','Vinilo adhesivo','DTF UV','Otra')),
 machine_id uuid references public.workshop_machines(id),
 print_width_cm numeric check(print_width_cm>0),
 print_height_cm numeric check(print_height_cm>0),
 temperature_c numeric check(temperature_c>0),
 duration_seconds numeric check(duration_seconds>0),
 pressure text,
 paper text,
 color_profile text,
 mirror boolean,
 template_url text,
 notes text not null default '',
 validation_status text not null default 'Borrador' check(validation_status in ('Borrador','En prueba','Validada')),
 created_at timestamptz not null default now(),
 check(num_nonnulls(base_item_id,mug_model_id)=1)
);
create index workshop_events_machine_idx on public.workshop_machine_events(machine_id);
create index workshop_recipe_base_idx on public.workshop_recipes(base_item_id);
create index workshop_recipe_mug_idx on public.workshop_recipes(mug_model_id);
create index workshop_recipe_machine_idx on public.workshop_recipes(machine_id);
do $$
declare t text;
begin
 foreach t in array array['workshop_machines','workshop_machine_events','workshop_recipes'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert,update on public.%I to authenticated',t);
 execute format('create policy workshop_access on public.%I for all to authenticated using (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>''email'','''')))) with check (exists(select 1 from public.aihxo_authorized_users au where au.active and lower(au.email)=lower(coalesce((select auth.jwt())->>''email'',''''))))',t);
 end loop;
end $$;
commit;