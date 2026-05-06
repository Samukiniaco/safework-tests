
-- ============================================
-- 1. REALTIME: re-add tables to publication
-- ============================================
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY['posts','comments','post_likes','comment_likes','post_reposts','notifications','follows','profiles']) LOOP
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', t);
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION WHEN duplicate_object THEN
      -- already in publication
      NULL;
    END;
  END LOOP;
END $$;

-- ============================================
-- 2. NOTIFICATION PREFERENCES
-- ============================================
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY,
  notify_likes boolean NOT NULL DEFAULT true,
  notify_comments boolean NOT NULL DEFAULT true,
  notify_reposts boolean NOT NULL DEFAULT true,
  notify_follows boolean NOT NULL DEFAULT true,
  notify_mentions boolean NOT NULL DEFAULT true,
  email_digest boolean NOT NULL DEFAULT false,
  quiet_hours_start text,
  quiet_hours_end text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users view own notification preferences"
ON public.notification_preferences FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users insert own notification preferences"
ON public.notification_preferences FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own notification preferences" ON public.notification_preferences;
CREATE POLICY "Users update own notification preferences"
ON public.notification_preferences FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

CREATE TRIGGER trg_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper to read preference (defaults to true if no row exists)
CREATE OR REPLACE FUNCTION public.notification_enabled(_user_id uuid, _type text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pref public.notification_preferences%ROWTYPE;
BEGIN
  SELECT * INTO v_pref FROM public.notification_preferences WHERE user_id = _user_id;
  IF NOT FOUND THEN RETURN true; END IF;
  RETURN CASE _type
    WHEN 'like' THEN v_pref.notify_likes
    WHEN 'comment' THEN v_pref.notify_comments
    WHEN 'repost' THEN v_pref.notify_reposts
    WHEN 'follow' THEN v_pref.notify_follows
    WHEN 'mention' THEN v_pref.notify_mentions
    ELSE true
  END;
END;
$$;

-- Update trigger functions to honor preferences
CREATE OR REPLACE FUNCTION public.notify_post_like()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id uuid;
BEGIN
  SELECT user_id INTO owner_id FROM public.posts WHERE id = NEW.post_id;
  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND public.notification_enabled(owner_id, 'like') THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, post_id)
    VALUES (owner_id, NEW.user_id, 'like', NEW.post_id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_post_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id uuid;
BEGIN
  SELECT user_id INTO owner_id FROM public.posts WHERE id = NEW.post_id;
  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND public.notification_enabled(owner_id, 'comment') THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, post_id, comment_id)
    VALUES (owner_id, NEW.user_id, 'comment', NEW.post_id, NEW.id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.notify_post_repost()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id uuid;
BEGIN
  SELECT user_id INTO owner_id FROM public.posts WHERE id = NEW.post_id;
  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND public.notification_enabled(owner_id, 'repost') THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, post_id)
    VALUES (owner_id, NEW.user_id, 'repost', NEW.post_id);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.handle_follow_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET followers = followers + 1 WHERE user_id = NEW.following_id;
    UPDATE public.profiles SET following = following + 1 WHERE user_id = NEW.follower_id;
    IF public.notification_enabled(NEW.following_id, 'follow') THEN
      INSERT INTO public.notifications (recipient_id, actor_id, type)
      VALUES (NEW.following_id, NEW.follower_id, 'follow');
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET followers = GREATEST(followers - 1, 0) WHERE user_id = OLD.following_id;
    UPDATE public.profiles SET following = GREATEST(following - 1, 0) WHERE user_id = OLD.follower_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END $$;

-- ============================================
-- 3. NOTIFICATION RETENTION
-- ============================================
CREATE OR REPLACE FUNCTION public.purge_old_notifications()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  DELETE FROM public.notifications
  WHERE read = true AND created_at < now() - interval '30 days';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- ============================================
-- 4. PROFILE LINKS
-- ============================================
CREATE TABLE IF NOT EXISTS public.profile_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text NOT NULL,
  url text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  verdict text,
  checked_at timestamptz,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profile_links_user_id ON public.profile_links(user_id);

ALTER TABLE public.profile_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Profile links viewable by authenticated" ON public.profile_links;
CREATE POLICY "Profile links viewable by authenticated"
ON public.profile_links FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Users insert own profile links" ON public.profile_links;
CREATE POLICY "Users insert own profile links"
ON public.profile_links FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own profile links" ON public.profile_links;
CREATE POLICY "Users update own profile links"
ON public.profile_links FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own profile links" ON public.profile_links;
CREATE POLICY "Users delete own profile links"
ON public.profile_links FOR DELETE TO authenticated
USING (auth.uid() = user_id);

-- Cap of 5 links per user
CREATE OR REPLACE FUNCTION public.enforce_profile_links_cap()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM public.profile_links WHERE user_id = NEW.user_id) >= 5 THEN
    RAISE EXCEPTION 'Limite de 5 links por perfil atingido';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_profile_links_cap ON public.profile_links;
CREATE TRIGGER trg_profile_links_cap
  BEFORE INSERT ON public.profile_links
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_links_cap();

CREATE TRIGGER trg_profile_links_updated_at
  BEFORE UPDATE ON public.profile_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================
-- 5. STAFF SELF-PROTECTION on account_status
-- ============================================
CREATE OR REPLACE FUNCTION public.guard_account_status_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  caller uuid := auth.uid();
  target_is_admin boolean;
  target_is_mod boolean;
  caller_is_admin boolean;
BEGIN
  -- bypass when no auth context (admin scripts/triggers)
  IF caller IS NULL THEN
    RETURN NEW;
  END IF;

  -- never allow self-ban / self-suspend
  IF NEW.user_id = caller AND (
    COALESCE(NEW.banned, false) = true
    OR COALESCE(NEW.can_post, true) = false
  ) THEN
    RAISE EXCEPTION 'Você não pode banir ou suspender a si mesmo';
  END IF;

  -- check target roles
  SELECT public.has_role(NEW.user_id, 'admin'::app_role) INTO target_is_admin;
  SELECT public.has_role(NEW.user_id, 'moderator'::app_role) INTO target_is_mod;
  SELECT public.has_role(caller, 'admin'::app_role) INTO caller_is_admin;

  -- nobody can act against an admin (except themselves, blocked above)
  IF target_is_admin AND NEW.user_id <> caller THEN
    RAISE EXCEPTION 'Não é permitido moderar uma conta de administrador';
  END IF;

  -- only admins can act against moderators
  IF target_is_mod AND NEW.user_id <> caller AND NOT caller_is_admin THEN
    RAISE EXCEPTION 'Apenas administradores podem moderar uma conta de moderador';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_account_status ON public.account_status;
CREATE TRIGGER trg_guard_account_status
  BEFORE INSERT OR UPDATE ON public.account_status
  FOR EACH ROW EXECUTE FUNCTION public.guard_account_status_changes();

-- ============================================
-- 6. INDEXES for admin queries
-- ============================================
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);
CREATE INDEX IF NOT EXISTS idx_account_status_banned ON public.account_status(banned);
CREATE INDEX IF NOT EXISTS idx_notifications_read_created ON public.notifications(read, created_at);
