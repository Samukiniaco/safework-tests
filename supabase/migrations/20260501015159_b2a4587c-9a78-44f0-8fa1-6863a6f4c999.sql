
-- =========================================
-- 1) ANNOUNCEMENTS (Stories de 24h)
-- =========================================
CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  content text NOT NULL DEFAULT '',
  media jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);

CREATE INDEX idx_announcements_user_created ON public.announcements (user_id, created_at DESC);
CREATE INDEX idx_announcements_expires ON public.announcements (expires_at);

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Announcements viewable by authenticated"
  ON public.announcements FOR SELECT TO authenticated USING (true);

CREATE POLICY "Users create own announcements"
  ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner or mods delete announcements"
  ON public.announcements FOR DELETE TO authenticated
  USING (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'admin'::app_role)
    OR public.has_role(auth.uid(), 'moderator'::app_role)
  );

ALTER PUBLICATION supabase_realtime ADD TABLE public.announcements;

CREATE OR REPLACE FUNCTION public.purge_expired_announcements()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE n integer;
BEGIN
  DELETE FROM public.announcements WHERE expires_at < now();
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- =========================================
-- 2) PROFILES — currículo
-- =========================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS user_type text NOT NULL DEFAULT 'worker',
  ADD COLUMN IF NOT EXISTS academic_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cv jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS cv_file_url text NOT NULL DEFAULT '';

-- =========================================
-- 3) STORAGE BUCKETS
-- =========================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('post-media', 'post-media', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('announcement-media', 'announcement-media', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('cv-files', 'cv-files', true)
ON CONFLICT (id) DO NOTHING;

-- post-media policies
CREATE POLICY "post-media public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'post-media');

CREATE POLICY "post-media users upload own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'post-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "post-media users delete own"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'post-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- announcement-media policies
CREATE POLICY "announcement-media public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'announcement-media');

CREATE POLICY "announcement-media users upload own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'announcement-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "announcement-media users delete own"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'announcement-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- cv-files policies
CREATE POLICY "cv-files public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'cv-files');

CREATE POLICY "cv-files users upload own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'cv-files'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "cv-files users delete own"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'cv-files'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
