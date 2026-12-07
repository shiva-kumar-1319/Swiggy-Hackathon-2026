-- Swiggy MessMate Seed Data
-- Run this AFTER schema.sql in Supabase SQL Editor

-- Insert 3 Restaurants
INSERT INTO restaurants (name, address, fssai_license, avg_hygiene_score) VALUES
  ('Green Leaf Kitchen', 'Block A, Campus Food Court, IIIT Delhi', 'FSSAI/123456/2024', 4.8),
  ('Spice Route', 'Block B, Campus Food Court, IIIT Delhi', 'FSSAI/123457/2024', 4.5),
  ('Healthy Bowl Co.', 'Block C, Campus Food Court, IIIT Delhi', 'FSSAI/123458/2024', 4.9)
ON CONFLICT DO NOTHING;

-- Get restaurant IDs for meal insertion
DO $$
DECLARE
  r1_id UUID;
  r2_id UUID;
  r3_id UUID;
BEGIN
  SELECT id INTO r1_id FROM restaurants WHERE name = 'Green Leaf Kitchen';
  SELECT id INTO r2_id FROM restaurants WHERE name = 'Spice Route';
  SELECT id INTO r3_id FROM restaurants WHERE name = 'Healthy Bowl Co.';

  -- Insert 10 Meals
  INSERT INTO meals (restaurant_id, name, price, cuisine_type, nutrition_info, available_slots, max_capacity, hygiene_score) VALUES
    -- Green Leaf Kitchen (North Indian)
    (r1_id, 'Paneer Butter Masala with Jeera Rice', 180, 'North Indian', '{"calories": 650, "protein": 22, "carbs": 78, "fat": 28}', 30, 50, 4.8),
    (r1_id, 'Dal Makhani with Butter Naan', 150, 'North Indian', '{"calories": 580, "protein": 18, "carbs": 85, "fat": 20}', 25, 40, 4.8),
    (r1_id, 'Veg Biryani with Raita', 160, 'North Indian', '{"calories": 520, "protein": 12, "carbs": 92, "fat": 12}', 35, 50, 4.7),
    (r1_id, 'Chole Bhature', 140, 'North Indian', '{"calories": 620, "protein": 15, "carbs": 88, "fat": 25}', 20, 30, 4.6),
    
    -- Spice Route (South Indian + Chinese)
    (r2_id, 'Masala Dosa with Sambar & Chutney', 120, 'South Indian', '{"calories": 420, "protein": 10, "carbs": 75, "fat": 10}', 40, 60, 4.5),
    (r2_id, 'Veg Fried Rice with Manchurian', 150, 'Chinese', '{"calories": 550, "protein": 12, "carbs": 82, "fat": 20}', 30, 45, 4.4),
    (r2_id, 'Idli Vada Combo', 100, 'South Indian', '{"calories": 320, "protein": 8, "carbs": 65, "fat": 4}', 50, 70, 4.6),
    (r2_id, 'Hakka Noodles with Veg Manchurian', 140, 'Chinese', '{"calories": 480, "protein": 11, "carbs": 78, "fat": 16}', 25, 40, 4.3),
    
    -- Healthy Bowl Co. (Healthy/Continental)
    (r3_id, 'Quinoa Buddha Bowl', 220, 'Continental', '{"calories": 450, "protein": 18, "carbs": 55, "fat": 18}', 20, 30, 4.9),
    (r3_id, 'Grilled Chicken Salad Bowl', 250, 'Continental', '{"calories": 380, "protein": 35, "carbs": 25, "fat": 15}', 15, 25, 4.9)
  ON CONFLICT DO NOTHING;
END $$;

-- Insert 2 Sample Users (passwords handled by Supabase Auth)
-- Note: These users need to be created via Supabase Auth first
-- INSERT INTO users (id, phone, name, hostel_block, dietary_pref, budget_range) VALUES
--   ('00000000-0000-0000-0000-000000000001', '+919876543210', 'Arjun Sharma', 'Block A', 'vegetarian', '2000-3000'),
--   ('00000000-0000-0000-0000-000000000002', '+919876543211', 'Priya Patel', 'Block B', 'non-vegetarian', '2500-3500')
-- ON CONFLICT (phone) DO NOTHING;

-- Sample Subscriptions (will be created after users exist via auth)
-- INSERT INTO subscriptions (user_id, plan_type, status, qr_code, start_date, end_date) VALUES
--   ('00000000-0000-0000-0000-000000000001', 'pro', 'active', 'QR_ARJUN_001', NOW(), NOW() + INTERVAL '30 days'),
--   ('00000000-0000-0000-0000-000000000002', 'premium', 'active', 'QR_PRIYA_001', NOW(), NOW() + INTERVAL '30 days');

-- Sample Meal Ratings
-- INSERT INTO meal_ratings (meal_id, user_id, rating, feedback) VALUES
--   ((SELECT id FROM meals WHERE name = 'Paneer Butter Masala with Jeera Rice' LIMIT 1), '00000000-0000-0000-0000-000000000001', 5, 'Delicious and fresh!'),
--   ((SELECT id FROM meals WHERE name = 'Masala Dosa with Sambar & Chutney' LIMIT 1), '00000000-0000-0000-0000-000000000002', 4, 'Good but could be crispier');

-- Sample Delivery Batches
-- INSERT INTO delivery_batches (hostel_block, meal_ids, partner_id, status, scheduled_time) VALUES
--   ('Block A', ARRAY[(SELECT id FROM meals WHERE name = 'Paneer Butter Masala with Jeera Rice' LIMIT 1)], NULL, 'pending', NOW() + INTERVAL '2 hours'),
--   ('Block B', ARRAY[(SELECT id FROM meals WHERE name = 'Masala Dosa with Sambar & Chutney' LIMIT 1)], NULL, 'pending', NOW() + INTERVAL '2 hours');