-- Persistent orders, Realtime, and Razorpay/subscription hardening.
-- Safe to run repeatedly in the Supabase SQL Editor.

-- ---------------------------------------------------------------------------
-- 1. Persistent meal orders
-- ---------------------------------------------------------------------------
create table if not exists public.orders (
  id text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  meal_id text not null,
  meal_name text not null,
  image_url text,
  dietary_pref text not null check (dietary_pref in ('veg', 'non_veg', 'vegan')),
  restaurant_name text,
  quantity integer not null check (quantity between 1 and 4),
  unit_price integer not null check (unit_price >= 0),
  total_price integer not null check (total_price >= 0),
  slot text not null check (slot in ('lunch', 'dinner')),
  pickup_time text not null,
  pickup_location text not null,
  student_name text not null,
  student_phone text,
  status text not null default 'booked'
    check (status in ('booked', 'preparing', 'ready', 'picked_up', 'cancelled')),
  auto_advance boolean not null default true,
  idempotency_key text not null,
  picked_up_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists idx_orders_user_created
  on public.orders (user_id, created_at desc);

create index if not exists idx_orders_status
  on public.orders (status);

alter table public.orders enable row level security;

drop policy if exists "Users can read own orders" on public.orders;
create policy "Users can read own orders" on public.orders
  for select using (auth.uid() = user_id);

drop policy if exists "Users can insert own orders" on public.orders;
create policy "Users can insert own orders" on public.orders
  for insert with check (auth.uid() = user_id);

-- Only the service-role server API may mark pickup or change order status.

-- ---------------------------------------------------------------------------
-- 2. Subscription payment + pickup columns used by the API routes
-- ---------------------------------------------------------------------------
alter table public.subscriptions
  add column if not exists razorpay_order_id text,
  add column if not exists razorpay_payment_id text,
  add column if not exists razorpay_signature text,
  add column if not exists activated_at timestamptz,
  add column if not exists failure_reason text,
  add column if not exists picked_up_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists cancelled_at timestamptz;

create unique index if not exists idx_subscriptions_razorpay_order_id
  on public.subscriptions (razorpay_order_id)
  where razorpay_order_id is not null;

alter table public.subscriptions
  drop constraint if exists subscriptions_status_check;

alter table public.subscriptions
  add constraint subscriptions_status_check
  check (status in ('pending', 'active', 'failed', 'picked_up', 'delivered', 'cancelled', 'expired'));

-- ---------------------------------------------------------------------------
-- 3. Realtime for student order/pickup status updates
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'orders'
    ) then
      alter publication supabase_realtime add table public.orders;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'subscriptions'
    ) then
      alter publication supabase_realtime add table public.subscriptions;
    end if;
  end if;
end $$;
