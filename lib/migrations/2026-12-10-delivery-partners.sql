-- Delivery partners used by the batch delivery scheduler.
-- Safe to run repeatedly against an existing MessMate database.

create extension if not exists pgcrypto;

create table if not exists public.delivery_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  vehicle_type text not null default 'bike',
  vehicle_number text,
  hostel_blocks text[] not null default '{}',
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_delivery_partners_available
  on public.delivery_partners (is_available);

create index if not exists idx_delivery_partners_hostel_blocks
  on public.delivery_partners using gin (hostel_blocks);

alter table public.delivery_partners enable row level security;

-- Demo partners so batch creation can assign a driver immediately.
insert into public.delivery_partners
  (id, name, phone, vehicle_type, vehicle_number, hostel_blocks)
values
  (
    '11111111-1111-4111-8111-111111111111',
    'Ravi Kumar',
    '9876500001',
    'bike',
    'KA-01-AB-1234',
    array['Block A', 'Block B', 'Block C']
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'Suresh Rao',
    '9876500002',
    'scooter',
    'KA-01-CD-5678',
    array['Block D', 'Block E', 'Block F']
  ),
  (
    '33333333-3333-4333-8333-333333333333',
    'Imran Khan',
    '9876500003',
    'bike',
    'KA-01-EF-9012',
    array['Block G', 'Block H', 'Block I', 'Block J']
  )
on conflict (id) do nothing;
