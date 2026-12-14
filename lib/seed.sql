-- Swiggy MessMate Seed Data
-- New projects: run after schema.sql. Existing projects: apply the meal-catalog migration first.

-- Insert 3 Restaurants only when missing, so reruns stay idempotent
INSERT INTO restaurants (name, address, fssai_license, avg_hygiene_score)
SELECT seed.name, seed.address, seed.fssai_license, seed.avg_hygiene_score
FROM (VALUES
  ('Green Leaf Kitchen', 'Block A, Campus Food Court, MVSR Engineering College', 'FSSAI/123456/2024', 4.8),
  ('Spice Route', 'Block B, Campus Food Court, MVSR Engineering College', 'FSSAI/123457/2024', 4.5),
  ('Healthy Bowl Co.', 'Block C, Campus Food Court, MVSR Engineering College', 'FSSAI/123458/2024', 4.9)
) AS seed(name, address, fssai_license, avg_hygiene_score)
WHERE NOT EXISTS (
  SELECT 1 FROM restaurants r WHERE r.name = seed.name
);

-- Get restaurant IDs for meal insertion
DO $$
DECLARE
  r1_id UUID;
  r2_id UUID;
  r3_id UUID;
BEGIN
  SELECT id INTO r1_id FROM restaurants WHERE name = 'Green Leaf Kitchen' ORDER BY created_at, id LIMIT 1;
  SELECT id INTO r2_id FROM restaurants WHERE name = 'Spice Route' ORDER BY created_at, id LIMIT 1;
  SELECT id INTO r3_id FROM restaurants WHERE name = 'Healthy Bowl Co.' ORDER BY created_at, id LIMIT 1;

  -- Insert the catalog only when that restaurant/name pair is missing.
  INSERT INTO meals (restaurant_id, name, price, cuisine_type, nutrition_info, available_slots, max_capacity, hygiene_score)
  SELECT
    seed.restaurant_id,
    seed.name,
    seed.price,
    seed.cuisine_type,
    seed.nutrition_info::jsonb,
    seed.available_slots,
    seed.max_capacity,
    seed.hygiene_score
  FROM (VALUES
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
    (r3_id, 'Grilled Chicken Salad Bowl', 250, 'Continental', '{"calories": 380, "protein": 35, "carbs": 25, "fat": 15}', 15, 25, 4.9),

    -- Additional vegan, vegetarian and non-vegetarian menu items
    (r1_id, 'Chickpea & Spinach Curry with Brown Rice', 170, 'North Indian', '{"calories": 490, "protein": 20, "carbs": 72, "fat": 12}', 24, 35, 4.8),
    (r3_id, 'Tofu Stir-Fry Protein Bowl', 210, 'Healthy', '{"calories": 510, "protein": 26, "carbs": 58, "fat": 16}', 18, 30, 4.9),
    (r3_id, 'Vegan Lentil Khichdi', 160, 'Healthy', '{"calories": 430, "protein": 17, "carbs": 68, "fat": 9}', 22, 35, 4.8),
    (r3_id, 'Avocado Chickpea Salad', 230, 'Healthy', '{"calories": 390, "protein": 16, "carbs": 42, "fat": 18}', 16, 25, 4.9),
    (r2_id, 'Vegan Masala Dosa with Coconut Chutney', 150, 'South Indian', '{"calories": 400, "protein": 9, "carbs": 70, "fat": 10}', 26, 40, 4.7),
    (r1_id, 'Butter Chicken with Jeera Rice', 240, 'North Indian', '{"calories": 720, "protein": 36, "carbs": 76, "fat": 26}', 18, 30, 4.8),
    (r2_id, 'Chicken Dum Biryani', 240, 'North Indian', '{"calories": 680, "protein": 32, "carbs": 80, "fat": 22}', 20, 35, 4.7),
    (r1_id, 'Egg Curry with Steamed Rice', 180, 'North Indian', '{"calories": 560, "protein": 24, "carbs": 72, "fat": 17}', 24, 40, 4.6),
    (r2_id, 'Chicken Tikka Wrap', 220, 'North Indian', '{"calories": 510, "protein": 33, "carbs": 48, "fat": 18}', 20, 35, 4.8),
    (r3_id, 'Fish Curry with Steamed Rice', 260, 'South Indian', '{"calories": 590, "protein": 31, "carbs": 70, "fat": 18}', 14, 25, 4.8)
  ) AS seed(restaurant_id, name, price, cuisine_type, nutrition_info, available_slots, max_capacity, hygiene_score)
  WHERE NOT EXISTS (
    SELECT 1 FROM meals m
    WHERE m.restaurant_id = seed.restaurant_id AND m.name = seed.name
  );

  UPDATE meals AS meal
  SET dietary_pref = catalog.dietary_pref,
      image_url = catalog.image_url,
      avg_rating = catalog.avg_rating,
      rating_count = catalog.rating_count,
      delivery_eta_minutes = catalog.delivery_eta_minutes,
      time_slots = ARRAY['11:30', '13:00', '19:00']::TEXT[]
  FROM (VALUES
    ('Paneer Butter Masala with Jeera Rice', 'veg', 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80', 4.7, 186, 25),
    ('Dal Makhani with Butter Naan', 'veg', 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80', 4.6, 142, 28),
    ('Veg Biryani with Raita', 'veg', 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80', 4.5, 97, 30),
    ('Chole Bhature', 'veg', 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80', 4.4, 113, 24),
    ('Masala Dosa with Sambar & Chutney', 'veg', 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=80', 4.6, 205, 22),
    ('Veg Fried Rice with Manchurian', 'veg', 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=900&q=80', 4.3, 81, 27),
    ('Idli Vada Combo', 'veg', 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=900&q=80', 4.5, 132, 20),
    ('Hakka Noodles with Veg Manchurian', 'veg', 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=80', 4.2, 74, 29),
    ('Quinoa Buddha Bowl', 'vegan', 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80', 4.8, 154, 26),
    ('Grilled Chicken Salad Bowl', 'non_veg', 'https://images.unsplash.com/photo-1532550907401-a500c9a57435?auto=format&fit=crop&w=900&q=80', 4.8, 176, 26),
    ('Chickpea & Spinach Curry with Brown Rice', 'vegan', 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80', 4.6, 93, 28),
    ('Tofu Stir-Fry Protein Bowl', 'vegan', 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=900&q=80', 4.7, 118, 24),
    ('Vegan Lentil Khichdi', 'vegan', 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=900&q=80', 4.5, 67, 23),
    ('Avocado Chickpea Salad', 'vegan', 'https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&q=80', 4.7, 89, 25),
    ('Vegan Masala Dosa with Coconut Chutney', 'vegan', 'https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=80', 4.4, 58, 22),
    ('Butter Chicken with Jeera Rice', 'non_veg', 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80', 4.7, 221, 30),
    ('Chicken Dum Biryani', 'non_veg', 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=80', 4.6, 198, 32),
    ('Egg Curry with Steamed Rice', 'non_veg', 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=900&q=80', 4.4, 106, 27),
    ('Chicken Tikka Wrap', 'non_veg', 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=900&q=80', 4.6, 127, 24),
    ('Fish Curry with Steamed Rice', 'non_veg', 'https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=900&q=80', 4.5, 72, 34)
  ) AS catalog(name, dietary_pref, image_url, avg_rating, rating_count, delivery_eta_minutes)
  WHERE meal.name = catalog.name;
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
--   ('00000000-0000-0000-0000-000000000002', 'gym', 'active', 'QR_PRIYA_001', NOW(), NOW() + INTERVAL '30 days');

-- Sample Meal Ratings
-- INSERT INTO meal_ratings (meal_id, user_id, rating, feedback) VALUES
--   ((SELECT id FROM meals WHERE name = 'Paneer Butter Masala with Jeera Rice' LIMIT 1), '00000000-0000-0000-0000-000000000001', 5, 'Delicious and fresh!'),
--   ((SELECT id FROM meals WHERE name = 'Masala Dosa with Sambar & Chutney' LIMIT 1), '00000000-0000-0000-0000-000000000002', 4, 'Good but could be crispier');

-- Sample Delivery Batches
-- INSERT INTO delivery_batches (hostel_block, meal_ids, partner_id, status, scheduled_time) VALUES
--   ('Block A', ARRAY[(SELECT id FROM meals WHERE name = 'Paneer Butter Masala with Jeera Rice' LIMIT 1)], NULL, 'pending', NOW() + INTERVAL '2 hours'),
--   ('Block B', ARRAY[(SELECT id FROM meals WHERE name = 'Masala Dosa with Sambar & Chutney' LIMIT 1)], NULL, 'pending', NOW() + INTERVAL '2 hours');
