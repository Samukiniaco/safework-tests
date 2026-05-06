-- =========================================================
-- 1) POLLS / POLL VOTES
-- =========================================================
CREATE TABLE public.polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL UNIQUE,
  user_id uuid NOT NULL,
  question text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  closes_at timestamptz NOT NULL,
  show_results boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.poll_votes (
  poll_id uuid NOT NULL,
  user_id uuid NOT NULL,
  option_id text NOT NULL,
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);

ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Polls viewable by authenticated"
  ON public.polls FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users create own polls"
  ON public.polls FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.user_id = auth.uid()));
CREATE POLICY "Users delete own polls"
  ON public.polls FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Poll votes viewable by authenticated"
  ON public.poll_votes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own votes"
  ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.polls pl WHERE pl.id = poll_id AND pl.closes_at > now()));
CREATE POLICY "Users delete own votes"
  ON public.poll_votes FOR DELETE TO authenticated USING (auth.uid() = user_id);

ALTER PUBLICATION supabase_realtime ADD TABLE public.polls;
ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_votes;

-- =========================================================
-- 2) PGR FILES BUCKET (public read, owner-only write)
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('pgr-files', 'pgr-files', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "PGR files publicly readable"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'pgr-files');

CREATE POLICY "Users upload own PGR files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'pgr-files' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users update own PGR files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'pgr-files' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users delete own PGR files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'pgr-files' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Also ensure risk-photos has owner upload policies (idempotent guards)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Users upload own risk photos') THEN
    CREATE POLICY "Users upload own risk photos"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'risk-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Users delete own risk photos') THEN
    CREATE POLICY "Users delete own risk photos"
      ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'risk-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
  END IF;
END $$;

-- =========================================================
-- 3) BAN ENFORCEMENT TRIGGERS
-- =========================================================
CREATE OR REPLACE FUNCTION public.enforce_can_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  st public.account_status%ROWTYPE;
BEGIN
  SELECT * INTO st FROM public.account_status WHERE user_id = auth.uid();
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  IF st.banned IS TRUE THEN
    RAISE EXCEPTION 'Conta banida — ação bloqueada';
  END IF;
  IF st.banned_until IS NOT NULL AND st.banned_until > now() THEN
    RAISE EXCEPTION 'Conta suspensa até %', st.banned_until;
  END IF;
  IF st.can_post IS FALSE THEN
    RAISE EXCEPTION 'Sua conta está sem permissão para publicar/comentar';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_can_post_posts ON public.posts;
CREATE TRIGGER trg_enforce_can_post_posts
  BEFORE INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_can_post();

DROP TRIGGER IF EXISTS trg_enforce_can_post_comments ON public.comments;
CREATE TRIGGER trg_enforce_can_post_comments
  BEFORE INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_can_post();

-- Revoke sessions when user gets banned/suspended
CREATE OR REPLACE FUNCTION public.revoke_sessions_on_ban()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF (NEW.banned IS TRUE AND COALESCE(OLD.banned, false) IS DISTINCT FROM true)
     OR (NEW.banned_until IS NOT NULL AND NEW.banned_until > now()
         AND (OLD.banned_until IS NULL OR OLD.banned_until <= now())) THEN
    DELETE FROM auth.refresh_tokens WHERE user_id = NEW.user_id::text;
    DELETE FROM auth.sessions WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_revoke_sessions_on_ban ON public.account_status;
CREATE TRIGGER trg_revoke_sessions_on_ban
  AFTER INSERT OR UPDATE ON public.account_status
  FOR EACH ROW EXECUTE FUNCTION public.revoke_sessions_on_ban();