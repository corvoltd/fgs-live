-- =====================================================================
--  FGS LIVE  -  Supabase schema   (run once in  SQL Editor > New query)
--  Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- 1. SETTINGS & LISTS --------------------------------------
create table if not exists public.app_settings (
  id           int primary key default 1 check (id = 1),
  company_name text    not null default 'FGS Live',
  public_view  boolean not null default true,   -- true = anyone can view the frontend, false = login required
  updated_at   timestamptz default now()
);
insert into public.app_settings (id) values (1) on conflict do nothing;

create table if not exists public.container_types (
  code         text primary key,                 -- 40HC, 20GP ...
  label        text not null,
  capacity_cbm numeric(8,2) not null,            -- practical loading capacity used for utilisation %
  inner_l      int, inner_w int, inner_h int,    -- inner size in mm (used by the calculator)
  sort         int not null default 0
);
create table if not exists public.customers (
  id bigserial primary key, name text not null unique, active boolean not null default true, sort int not null default 0
);
create table if not exists public.sizes   ( name text primary key, sort int not null default 0 );
create table if not exists public.periods ( name text primary key, sort int not null default 0 );

-- ---------- 2. ROLES, USERS, PERMISSIONS -----------------------------
create table if not exists public.roles (
  name        text primary key,
  label       text not null,
  description text,
  permissions text[] not null default '{}',
  is_system   boolean not null default false
);
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  role        text not null default 'viewer' references public.roles(name) on update cascade,
  permissions text[] not null default '{}',      -- the ticked "functions" for this user
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- role templates first (profiles references them)
insert into public.roles (name, label, description, permissions, is_system) values
 ('admin',          'Administrator',   'Full access to everything',                    '{}', true),
 ('manager',        'Manager',         'Everything except user / role management',     array['dashboard.view','stock.edit','stock.import','stock.delete','incomplete.manage','loading.edit','loading.delete','container.manage','container.finalize','container.delete','notifications.view','settings.manage','audit.view'], false),
 ('stock_officer',  'Stock Officer',   'Edits FGS Stock and incomplete bikes',         array['dashboard.view','stock.edit','stock.import','incomplete.manage'], false),
 ('loading_officer','Loading Officer', 'Plans loading and containers, gets alerts',    array['dashboard.view','loading.edit','container.manage','notifications.view'], false),
 ('shipping',       'Shipping',        'Confirms final loading date / loaded status',  array['dashboard.view','container.manage','container.finalize','notifications.view'], false),
 ('viewer',         'Viewer',          'Frontend view only (no admin dashboard)',      '{}', true)
on conflict (name) do nothing;

-- helper functions (SECURITY DEFINER so RLS policies can call them safely)
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active)
$$;

create or replace function public.has_perm(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and active and (role = 'admin' or p = any (permissions)))
$$;

create or replace function public.can_view() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select public_view from public.app_settings where id = 1), true) or public.is_active_user()
$$;

-- the FIRST user ever created becomes ADMIN, everybody else starts as viewer
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
          case when exists (select 1 from public.profiles where role = 'admin') then 'viewer' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 3. FGS STOCK  (the old "Register View") ------------------
create table if not exists public.fgs_stock (
  id           bigserial primary key,
  period       text not null,
  customer     text not null,
  sc           text,
  seq          int,
  model        text not null,
  size         text,
  ord_qty      int not null default 0 check (ord_qty >= 0),
  shipped_qty  int not null default 0 check (shipped_qty >= 0),
  in_store_qty int not null default 0 check (in_store_qty >= 0),
  to_produce   int generated always as (ord_qty - shipped_qty - in_store_qty) stored,
  approx_cbm   numeric(10,2) not null default 0,
  remarks      text,
  remarks2     text,
  sort_order   numeric not null default 0,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);
create index if not exists fgs_stock_cust_idx on public.fgs_stock (customer, period);

-- internal sheet "Uncompleted & Extra Bike" (only users with incomplete.manage can see it)
create table if not exists public.incomplete_bikes (
  id           bigserial primary key,
  customer     text,
  sc           text,
  seq          int,
  model        text not null,
  size         text,
  ord_qty      int not null default 0,
  shipped_qty  int not null default 0,
  in_store_qty int not null default 0,
  approx_cbm   numeric(10,2) not null default 0,
  remarks      text,
  remarks2     text,
  sort_order   numeric not null default 0,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);

-- ---------- 4. LOADING PLAN -----------------------------------------
create table if not exists public.loading_orders (          -- one row per order line (PC No / Seq)
  id             bigserial primary key,
  customer       text not null,
  pc_no          text,
  seq            int,
  model          text not null,
  color          text,
  size           text,
  carton_l       int, carton_w int, carton_h int,            -- carton measurement in mm
  cbm_per_bike   numeric(12,6) generated always as
                 (coalesce(carton_l,0)::numeric * coalesce(carton_w,0) * coalesce(carton_h,0) / 1000000000.0) stored,
  order_qty      int not null default 0 check (order_qty >= 0),
  plan_qty       int not null default 0 check (plan_qty  >= 0),   -- "Plan Qty" / "90% Qty"
  qty_in_fgs     int not null default 0 check (qty_in_fgs >= 0),
  production_bal int not null default 0 check (production_bal >= 0),
  remarks        text,
  sort_order     numeric not null default 0,
  updated_at     timestamptz not null default now(),
  updated_by     uuid
);
create index if not exists loading_orders_cust_idx on public.loading_orders (customer);

do $$ begin
  create type public.container_status as enum ('planned', 'done', 'loaded');
exception when duplicate_object then null; end $$;

create table if not exists public.containers (
  id                 bigserial primary key,
  customer           text not null,
  seq_no             int  not null default 1,
  code               text not null unique,
  type_code          text not null default '40HC' references public.container_types(code) on update cascade,
  status             public.container_status not null default 'planned',
  container_no       text,                     -- real container number (optional)
  expected_load_date date,
  actual_load_date   date,                     -- the day loading will really happen (alert 1 day before)
  final_load_date    date,                     -- confirmed final date -> status becomes "loaded"
  loaded_at          timestamptz,
  notes              text,
  sort_order         numeric not null default 0,
  updated_at         timestamptz not null default now(),
  updated_by         uuid
);
create index if not exists containers_cust_idx on public.containers (customer);

create table if not exists public.container_items (
  id           bigserial primary key,
  container_id bigint not null references public.containers(id) on delete cascade,
  order_id     bigint not null references public.loading_orders(id) on delete cascade,
  qty          int not null default 0 check (qty >= 0),
  updated_at   timestamptz not null default now(),
  unique (container_id, order_id)
);
create index if not exists container_items_order_idx on public.container_items (order_id);

-- ---------- 5. ACTIVITY LOG -----------------------------------------
create table if not exists public.audit_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  user_id    uuid,
  user_email text,
  table_name text not null,
  op         text not null,
  row_id     text,
  old_data   jsonb,
  new_data   jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); mail text;
begin
  if uid is null then return coalesce(new, old); end if;      -- ignore seed / service-role work
  select email into mail from public.profiles where id = uid;
  insert into public.audit_log (user_id, user_email, table_name, op, row_id, old_data, new_data)
  values (uid, mail, tg_table_name, tg_op,
          coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id'),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- ---------- 6. TRIGGERS ---------------------------------------------
create or replace function public.touch_row() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;

create or replace function public.containers_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;                -- seed / service role: no automatic rules

  -- only people with "container.finalize" may touch final date / loaded status
  if (tg_op = 'INSERT' and (new.status = 'loaded' or new.final_load_date is not null))
     or (tg_op = 'UPDATE' and (new.final_load_date is distinct from old.final_load_date
                               or (new.status is distinct from old.status and 'loaded' in (new.status::text, old.status::text)))) then
    if not public.has_perm('container.finalize') then
      raise exception 'Permission denied: "container.finalize" is required to set the final loading date / loaded status';
    end if;
  end if;

  if tg_op = 'UPDATE' and old.status = 'loaded' and new.status <> 'loaded'
     and new.final_load_date is not distinct from old.final_load_date then   -- reverted (status moved back)
    new.final_load_date := null; new.loaded_at := null;
  elsif new.final_load_date is not null then                      -- final date set  => loaded
    new.status := 'loaded';
    new.loaded_at := coalesce(case when tg_op = 'UPDATE' then old.loaded_at end, now());
  elsif new.status = 'loaded' then                                -- marked loaded without date => use actual / today
    new.final_load_date := coalesce(new.actual_load_date, current_date);
    new.loaded_at := coalesce(case when tg_op = 'UPDATE' then old.loaded_at end, now());
  else                                                            -- reverted
    new.final_load_date := null; new.loaded_at := null;
  end if;
  return new;
end $$;

create or replace function public.items_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid bigint := coalesce(new.container_id, old.container_id); st public.container_status;
begin
  if auth.uid() is null then return coalesce(new, old); end if;
  select status into st from public.containers where id = cid;
  if st = 'loaded' and not public.has_perm('container.finalize') then
    raise exception 'This container is already LOADED - only "container.finalize" users can change its items';
  end if;
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['fgs_stock','incomplete_bikes','loading_orders','containers'] loop
    execute format('drop trigger if exists trg_touch on public.%I', t);
    execute format('create trigger trg_touch before update on public.%I for each row execute function public.touch_row()', t);
  end loop;
  foreach t in array array['fgs_stock','incomplete_bikes','loading_orders','containers','container_items','app_settings','roles'] loop
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t);
  end loop;
end $$;

drop trigger if exists trg_containers_guard on public.containers;
create trigger trg_containers_guard before insert or update on public.containers
  for each row execute function public.containers_guard();
drop trigger if exists trg_items_guard on public.container_items;
create trigger trg_items_guard before insert or update or delete on public.container_items
  for each row execute function public.items_guard();

-- ---------- 7. SECURITY (Row Level Security) ------------------------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;
grant execute on all functions in schema public to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['app_settings','container_types','customers','sizes','periods','roles','profiles',
       'fgs_stock','incomplete_bikes','loading_orders','containers','container_items','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "p_sel" on public.%I', t);
    execute format('drop policy if exists "p_ins" on public.%I', t);
    execute format('drop policy if exists "p_upd" on public.%I', t);
    execute format('drop policy if exists "p_del" on public.%I', t);
  end loop;
end $$;

-- small helper that creates the 4 policies of a table (temporary, vanishes after this script)
create or replace function pg_temp.pol(t text, sel text, ins text, upd text, del text) returns void language plpgsql as $$
begin
  execute format('create policy "p_sel" on public.%I for select to anon, authenticated using (%s)', t, sel);
  if ins is not null then execute format('create policy "p_ins" on public.%I for insert to authenticated with check (%s)', t, ins); end if;
  if upd is not null then execute format('create policy "p_upd" on public.%I for update to authenticated using (%s) with check (%s)', t, upd, upd); end if;
  if del is not null then execute format('create policy "p_del" on public.%I for delete to authenticated using (%s)', t, del); end if;
end $$;

select pg_temp.pol('app_settings',    'true',              null, $$public.has_perm('settings.manage')$$, null);
select pg_temp.pol('container_types', 'public.can_view()', $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$);
select pg_temp.pol('customers',       'public.can_view()', $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$);
select pg_temp.pol('sizes',           'public.can_view()', $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$);
select pg_temp.pol('periods',         'public.can_view()', $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$, $$public.has_perm('settings.manage')$$);
select pg_temp.pol('roles',           'public.is_active_user()', $$public.has_perm('roles.manage')$$, $$public.has_perm('roles.manage')$$, $$public.has_perm('roles.manage') and not is_system$$);
select pg_temp.pol('profiles',        $$id = auth.uid() or public.has_perm('users.manage')$$, null, null, null);   -- changed only by the admin-users Edge Function
select pg_temp.pol('fgs_stock',       'public.can_view()', $$public.has_perm('stock.edit')$$, $$public.has_perm('stock.edit')$$, $$public.has_perm('stock.delete')$$);
select pg_temp.pol('incomplete_bikes',$$public.has_perm('incomplete.manage')$$, $$public.has_perm('incomplete.manage')$$, $$public.has_perm('incomplete.manage')$$, $$public.has_perm('incomplete.manage')$$);
select pg_temp.pol('loading_orders',  'public.can_view()', $$public.has_perm('loading.edit')$$, $$public.has_perm('loading.edit')$$, $$public.has_perm('loading.delete')$$);
select pg_temp.pol('containers',      'public.can_view()', $$public.has_perm('container.manage') or public.has_perm('container.finalize')$$, $$public.has_perm('container.manage') or public.has_perm('container.finalize')$$, $$public.has_perm('container.delete')$$);
select pg_temp.pol('container_items', 'public.can_view()', $$public.has_perm('loading.edit') or public.has_perm('container.manage')$$, $$public.has_perm('loading.edit') or public.has_perm('container.manage')$$, $$public.has_perm('loading.edit') or public.has_perm('container.manage')$$);
select pg_temp.pol('audit_log',       $$public.has_perm('audit.view')$$, null, null, null);

-- ---------- 8. REALTIME (instant sync) ------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['app_settings','container_types','customers','sizes','periods','fgs_stock','incomplete_bikes',
                             'loading_orders','containers','container_items'] loop
      begin execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then null; end;
    end loop;
  end if;
end $$;
