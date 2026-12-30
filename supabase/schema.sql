-- RutaFlex — Esquema Supabase (PostgreSQL + Realtime)
-- Ejecutar en Supabase → SQL Editor → New Query → Run

create table if not exists public.stores (
  id text primary key,
  name text not null,
  rate_per_shipment integer not null default 0,
  modality text not null default 'Flex',
  contact_name text,
  contact_phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.drivers (
  id text primary key,
  name text not null,
  phone text not null default '',
  vehicle text not null default '',
  plate text not null default '',
  zone text not null default '',
  rate_per_delivery integer not null default 0,
  active boolean not null default true
);

create table if not exists public.shipments (
  id text primary key,
  tracking_code text not null,
  store_id text references public.stores(id) on delete set null,
  collected_by_driver_id text references public.drivers(id) on delete set null,
  collected_at timestamptz,
  driver_id text references public.drivers(id) on delete set null,
  assigned_at timestamptz,
  created_at timestamptz not null default now(),
  scheduled_date text not null,
  recipient_name text not null default '',
  recipient_phone text not null default '',
  address text not null default '',
  locality text not null default '',
  postal_code text not null default '',
  shipping_type text not null default 'Flex',
  status text not null default 'Sin asignar',
  route_order integer not null default 99,
  proof jsonb,
  history jsonb not null default '[]'::jsonb,
  store_settled boolean not null default false,
  store_settlement_id text,
  driver_settled boolean not null default false,
  driver_settlement_id text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_shipments_tracking_code on public.shipments (tracking_code);
create index if not exists idx_shipments_driver_id on public.shipments (driver_id);
create index if not exists idx_shipments_store_id on public.shipments (store_id);
create index if not exists idx_shipments_status on public.shipments (status);

create table if not exists public.settlements (
  id text primary key,
  type text not null,
  entity_id text not null,
  entity_name text not null,
  shipment_ids jsonb not null default '[]'::jsonb,
  package_count integer not null default 0,
  unit_rate integer not null default 0,
  total_amount integer not null default 0,
  settled_at timestamptz not null default now(),
  note text
);

-- Habilitar Row Level Security (acceso abierto para operación inicial multi-chofer;
-- más adelante se puede restringir con Supabase Auth por rol)
alter table public.stores enable row level security;
alter table public.drivers enable row level security;
alter table public.shipments enable row level security;
alter table public.settlements enable row level security;

drop policy if exists "rutaflex_stores_all" on public.stores;
create policy "rutaflex_stores_all" on public.stores
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "rutaflex_drivers_all" on public.drivers;
create policy "rutaflex_drivers_all" on public.drivers
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "rutaflex_shipments_all" on public.shipments;
create policy "rutaflex_shipments_all" on public.shipments
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "rutaflex_settlements_all" on public.settlements;
create policy "rutaflex_settlements_all" on public.settlements
  for all to anon, authenticated using (true) with check (true);

-- Habilitar Supabase Realtime en las 4 tablas
do $$
begin
  alter publication supabase_realtime add table public.stores;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.drivers;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.shipments;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.settlements;
exception when duplicate_object then null;
end $$;
