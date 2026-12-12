-- Email + password auth migration (run in Supabase SQL Editor).
-- 1) Existing phone users keep their data; phone becomes optional.
-- 2) Email accounts get a profile row keyed by the Supabase Auth user ID.
ALTER TABLE public.users
  ALTER COLUMN phone DROP NOT NULL;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS email TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
  ON public.users (email)
  WHERE email IS NOT NULL;
