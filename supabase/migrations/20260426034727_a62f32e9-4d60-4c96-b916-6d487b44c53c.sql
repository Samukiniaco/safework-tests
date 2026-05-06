
-- Bucket for risk photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('risk-photos', 'risk-photos', true)
ON CONFLICT (id) DO NOTHING;

-- Public read
CREATE POLICY "Risk photos publicly readable"
ON storage.objects FOR SELECT
USING (bucket_id = 'risk-photos');

-- Owner write within their folder
CREATE POLICY "Users upload own risk photos"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'risk-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users update own risk photos"
ON storage.objects FOR UPDATE
USING (bucket_id = 'risk-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users delete own risk photos"
ON storage.objects FOR DELETE
USING (bucket_id = 'risk-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- PGR section cache
CREATE TABLE public.pgr_section_cache (
  risk_hash TEXT PRIMARY KEY,
  sections JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pgr_section_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read pgr cache"
ON public.pgr_section_cache FOR SELECT
TO authenticated
USING (true);
