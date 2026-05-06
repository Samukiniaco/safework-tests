-- Avatar crop metadata (jsonb) for GIF/image positioning
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_crop jsonb;

-- Allow admins/mods to delete any post
CREATE POLICY "Admins and mods delete any post"
ON public.posts
FOR DELETE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'moderator'::public.app_role)
);