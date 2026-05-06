-- 1) Recreate the missing trigger on auth.users so every new signup (email or Google)
-- gets a profile, default role and account_status row automatically.
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 2) Backfill profiles for any existing auth users that don't have one yet
-- (e.g. accounts created while the trigger was missing).
INSERT INTO public.profiles (user_id, name, email, role, company, cnpj, cnae, company_address, company_phone, bio)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', ''),
  COALESCE(u.email, ''),
  COALESCE(u.raw_user_meta_data->>'role', ''),
  COALESCE(u.raw_user_meta_data->>'company', ''),
  COALESCE(u.raw_user_meta_data->>'cnpj', ''),
  COALESCE(u.raw_user_meta_data->>'cnae', ''),
  COALESCE(u.raw_user_meta_data->>'company_address', ''),
  COALESCE(u.raw_user_meta_data->>'company_phone', ''),
  COALESCE(u.raw_user_meta_data->>'bio', '')
FROM auth.users u
LEFT JOIN public.profiles p ON p.user_id = u.id
WHERE p.user_id IS NULL;

-- Backfill default role + account_status for the same set
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'user'::public.app_role
FROM auth.users u
LEFT JOIN public.user_roles r ON r.user_id = u.id AND r.role = 'user'::public.app_role
WHERE r.user_id IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.account_status (user_id)
SELECT u.id
FROM auth.users u
LEFT JOIN public.account_status s ON s.user_id = u.id
WHERE s.user_id IS NULL
ON CONFLICT DO NOTHING;

-- 3) Reduce Cloud usage by aggressively pruning old login_events.
-- Keep only the last 30 days, and at most 20 events per user (most recent).
DELETE FROM public.login_events
WHERE created_at < now() - interval '30 days';

DELETE FROM public.login_events le
USING (
  SELECT id FROM (
    SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn
    FROM public.login_events
  ) t
  WHERE t.rn > 20
) old
WHERE le.id = old.id;

-- 4) Add a unique index to make the throttle cheaper and a retention helper function
-- callable from the cron / cleanup function.
CREATE INDEX IF NOT EXISTS idx_login_events_user_created_at
  ON public.login_events (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.purge_old_login_events()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n integer;
BEGIN
  DELETE FROM public.login_events WHERE created_at < now() - interval '30 days';
  GET DIAGNOSTICS n = ROW_COUNT;

  DELETE FROM public.login_events le
  USING (
    SELECT id FROM (
      SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY created_at DESC) AS rn
      FROM public.login_events
    ) t WHERE t.rn > 20
  ) old
  WHERE le.id = old.id;

  RETURN n;
END $$;