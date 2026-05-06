CREATE OR REPLACE FUNCTION public.enforce_profile_links_cap()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.profile_links WHERE user_id = NEW.user_id) >= 5 THEN
    RAISE EXCEPTION 'Limite de 5 links por perfil atingido';
  END IF;
  RETURN NEW;
END $$;