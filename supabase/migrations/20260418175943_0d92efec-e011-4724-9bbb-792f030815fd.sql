-- 1. App role enum
CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

-- 2. user_roles table
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "User roles viewable by authenticated"
  ON public.user_roles FOR SELECT TO authenticated
  USING (true);

-- 3. has_role security definer function (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- 4. account_status table (banned, can_post, suspension)
CREATE TABLE public.account_status (
  user_id uuid PRIMARY KEY,
  banned boolean NOT NULL DEFAULT false,
  banned_until timestamptz,
  can_post boolean NOT NULL DEFAULT true,
  suspension_reason text,
  banned_ips text[] DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.account_status ENABLE ROW LEVEL SECURITY;

-- Users can view their own status; admins/mods can view all
CREATE POLICY "Users view own status"
  ON public.account_status FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));

CREATE POLICY "Admins update account status"
  ON public.account_status FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));

CREATE POLICY "Admins insert account status"
  ON public.account_status FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'moderator'));

-- 5. login_events table (IP + user-agent capture)
CREATE TABLE public.login_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.login_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_login_events_user ON public.login_events(user_id, created_at DESC);

CREATE POLICY "Users view own login events"
  ON public.login_events FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Authenticated insert own login events"
  ON public.login_events FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- 6. ip_bans table (admin-only)
CREATE TABLE public.ip_bans (
  ip text PRIMARY KEY,
  banned_by uuid NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ip_bans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage ip bans"
  ON public.ip_bans FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 7. app_settings (key/value, admin-only). network_disabled flag lives here.
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view app settings"
  ON public.app_settings FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update app settings"
  ON public.app_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Seed flag (can only be enabled directly in DB to avoid accidental kill-switch from compromised admin UI)
INSERT INTO public.app_settings (key, value) VALUES ('network_disabled', '{"enabled": false}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 8. Update handle_new_user to also create default role + account_status
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    user_id, name, email, role, company, cnpj, cnae, company_address, company_phone, bio
  ) VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', ''),
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'role', ''),
    COALESCE(NEW.raw_user_meta_data->>'company', ''),
    COALESCE(NEW.raw_user_meta_data->>'cnpj', ''),
    COALESCE(NEW.raw_user_meta_data->>'cnae', ''),
    COALESCE(NEW.raw_user_meta_data->>'company_address', ''),
    COALESCE(NEW.raw_user_meta_data->>'company_phone', ''),
    COALESCE(NEW.raw_user_meta_data->>'bio', '')
  );

  -- Default role: user
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user'::public.app_role)
  ON CONFLICT DO NOTHING;

  -- Default account status
  INSERT INTO public.account_status (user_id)
  VALUES (NEW.id)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

-- Backfill existing users
INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'user'::public.app_role FROM public.profiles
ON CONFLICT DO NOTHING;

INSERT INTO public.account_status (user_id)
SELECT user_id FROM public.profiles
ON CONFLICT DO NOTHING;