ALTER TABLE public.meals
  ADD COLUMN IF NOT EXISTS time_slots TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS dietary_pref TEXT NOT NULL DEFAULT 'veg',
  ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS avg_rating NUMERIC(2,1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_eta_minutes INTEGER NOT NULL DEFAULT 30;

UPDATE public.meals
SET dietary_pref = CASE
  WHEN LOWER(name) LIKE '%chicken%' OR LOWER(name) LIKE '%fish%' OR LOWER(name) LIKE '%egg%' THEN 'non_veg'
  WHEN LOWER(name) LIKE '%quinoa buddha bowl%' THEN 'vegan'
  ELSE 'veg'
END
WHERE dietary_pref = 'veg';

UPDATE public.meals
SET time_slots = ARRAY['11:30', '13:00', '19:00']::TEXT[]
WHERE CARDINALITY(time_slots) = 0;

ALTER TABLE public.meals
  DROP CONSTRAINT IF EXISTS meals_dietary_pref_check,
  DROP CONSTRAINT IF EXISTS meals_avg_rating_check,
  DROP CONSTRAINT IF EXISTS meals_rating_count_check,
  DROP CONSTRAINT IF EXISTS meals_delivery_eta_minutes_check;

ALTER TABLE public.meals
  ADD CONSTRAINT meals_dietary_pref_check
    CHECK (dietary_pref IN ('veg', 'non_veg', 'vegan')),
  ADD CONSTRAINT meals_avg_rating_check
    CHECK (avg_rating >= 0 AND avg_rating <= 5),
  ADD CONSTRAINT meals_rating_count_check
    CHECK (rating_count >= 0),
  ADD CONSTRAINT meals_delivery_eta_minutes_check
    CHECK (delivery_eta_minutes BETWEEN 5 AND 180);

CREATE INDEX IF NOT EXISTS idx_meals_dietary_availability
  ON public.meals(dietary_pref, available_slots);
