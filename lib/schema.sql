-- Swiggy MessMate Database Schema
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT UNIQUE,
  phone TEXT UNIQUE,
  name TEXT,
  hostel_block TEXT,
  dietary_pref TEXT,
  budget_range TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Restaurants table
CREATE TABLE restaurants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  fssai_license TEXT NOT NULL,
  avg_hygiene_score NUMERIC(3,1) DEFAULT 0.0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Meals table
CREATE TABLE meals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  cuisine_type TEXT,
  nutrition_info JSONB,
  available_slots INTEGER DEFAULT 0,
  time_slots TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  max_capacity INTEGER NOT NULL,
  hygiene_score NUMERIC(3,1) DEFAULT 0.0,
  dietary_pref TEXT NOT NULL DEFAULT 'veg' CHECK (dietary_pref IN ('veg', 'non_veg', 'vegan')),
  image_url TEXT NOT NULL DEFAULT '',
  avg_rating NUMERIC(2,1) NOT NULL DEFAULT 0 CHECK (avg_rating >= 0 AND avg_rating <= 5),
  rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  delivery_eta_minutes INTEGER NOT NULL DEFAULT 30 CHECK (delivery_eta_minutes BETWEEN 5 AND 180),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Subscriptions table
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  plan_type TEXT NOT NULL CHECK (plan_type IN ('basic', 'pro', 'gym')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'failed', 'picked_up', 'delivered', 'cancelled', 'expired')),
  qr_code TEXT,
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_signature TEXT,
  activated_at TIMESTAMPTZ,
  failure_reason TEXT,
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Meal ratings table
CREATE TABLE meal_ratings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meal_id UUID REFERENCES meals(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  feedback TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Delivery partners table
CREATE TABLE delivery_partners (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  vehicle_type TEXT NOT NULL DEFAULT 'bike',
  vehicle_number TEXT,
  hostel_blocks TEXT[] NOT NULL DEFAULT '{}',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Delivery batches table
CREATE TABLE delivery_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  hostel_block TEXT NOT NULL,
  meal_ids UUID[] NOT NULL DEFAULT '{}',
  partner_id UUID,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'assigned', 'in_transit', 'delivered', 'cancelled')),
  scheduled_time TIMESTAMPTZ NOT NULL,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Meal orders table
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_id TEXT NOT NULL,
  meal_name TEXT NOT NULL,
  image_url TEXT,
  dietary_pref TEXT NOT NULL CHECK (dietary_pref IN ('veg', 'non_veg', 'vegan')),
  restaurant_name TEXT,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 4),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  total_price INTEGER NOT NULL CHECK (total_price >= 0),
  slot TEXT NOT NULL CHECK (slot IN ('lunch', 'dinner')),
  pickup_time TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_phone TEXT,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'preparing', 'ready', 'picked_up', 'cancelled')),
  auto_advance BOOLEAN NOT NULL DEFAULT TRUE,
  idempotency_key TEXT NOT NULL,
  picked_up_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);

-- Indexes for performance
CREATE INDEX idx_users_phone ON users(phone);
CREATE INDEX idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE UNIQUE INDEX idx_subscriptions_razorpay_order_id ON subscriptions(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE INDEX idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_meals_restaurant_id ON meals(restaurant_id);
CREATE INDEX idx_meals_available_slots ON meals(available_slots);
CREATE INDEX idx_meals_dietary_availability ON meals(dietary_pref, available_slots);
CREATE INDEX idx_meal_ratings_meal_id ON meal_ratings(meal_id);
CREATE INDEX idx_meal_ratings_user_id ON meal_ratings(user_id);
CREATE INDEX idx_delivery_batches_hostel_block ON delivery_batches(hostel_block);
CREATE INDEX idx_delivery_batches_status ON delivery_batches(status);
CREATE INDEX idx_delivery_batches_scheduled_time ON delivery_batches(scheduled_time);
CREATE INDEX idx_delivery_partners_available ON delivery_partners(is_available);

-- Row Level Security (RLS) Policies
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;

-- Users can only read/update their own data
CREATE POLICY "Users can read own data" ON users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own data" ON users
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own data" ON users
  FOR INSERT WITH CHECK (auth.uid() = id);

-- Subscriptions: users can read/update their own subscriptions
CREATE POLICY "Users can read own subscriptions" ON subscriptions
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own subscriptions" ON subscriptions
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own subscriptions" ON subscriptions
  FOR UPDATE USING (auth.uid() = user_id);

-- Orders: users can read and create their own orders. Pickup/status updates go
-- through the service-role server API after verifying a signed pickup token.
CREATE POLICY "Users can read own orders" ON orders
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own orders" ON orders
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Meals: anyone can read (public menu)
CREATE POLICY "Anyone can read meals" ON meals
  FOR SELECT USING (true);

-- Meal ratings: users can read all, insert/update own
CREATE POLICY "Anyone can read meal ratings" ON meal_ratings
  FOR SELECT USING (true);

CREATE POLICY "Users can insert own ratings" ON meal_ratings
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own ratings" ON meal_ratings
  FOR UPDATE USING (auth.uid() = user_id);

-- Delivery batches: read access for students in that hostel_block, write for partners/admins
CREATE POLICY "Students can read batches for their hostel" ON delivery_batches
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM users u 
      WHERE u.id = auth.uid() 
      AND u.hostel_block = delivery_batches.hostel_block
    )
  );

-- Restaurants: public read
CREATE POLICY "Anyone can read restaurants" ON restaurants
  FOR SELECT USING (true);

-- Realtime: live order and subscription status updates
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE orders;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'subscriptions'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE subscriptions;
    END IF;
  END IF;
END $$;