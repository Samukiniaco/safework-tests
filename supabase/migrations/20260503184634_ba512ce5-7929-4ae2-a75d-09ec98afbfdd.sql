
-- ============ ANNOUNCEMENTS social: likes, comments, reposts ============

ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS repost_of uuid;

CREATE TABLE IF NOT EXISTS public.announcement_likes (
  announcement_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);
ALTER TABLE public.announcement_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Announcement likes viewable by authenticated"
  ON public.announcement_likes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users create own announcement likes"
  ON public.announcement_likes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own announcement likes"
  ON public.announcement_likes FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.announcement_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id uuid NOT NULL,
  user_id uuid NOT NULL,
  parent_comment_id uuid,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.announcement_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Announcement comments viewable by authenticated"
  ON public.announcement_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users create own announcement comments"
  ON public.announcement_comments FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own announcement comments"
  ON public.announcement_comments FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'moderator'));
CREATE POLICY "Users update own announcement comments"
  ON public.announcement_comments FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.announcement_reposts (
  announcement_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id)
);
ALTER TABLE public.announcement_reposts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Announcement reposts viewable by authenticated"
  ON public.announcement_reposts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users create own announcement reposts"
  ON public.announcement_reposts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users delete own announcement reposts"
  ON public.announcement_reposts FOR DELETE TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_announcement_comments_aid ON public.announcement_comments(announcement_id);
CREATE INDEX IF NOT EXISTS idx_announcement_likes_aid ON public.announcement_likes(announcement_id);
CREATE INDEX IF NOT EXISTS idx_announcement_reposts_aid ON public.announcement_reposts(announcement_id);

-- ============ NOTIFICATIONS extension ============

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS announcement_id uuid;
ALTER TABLE public.notification_preferences ADD COLUMN IF NOT EXISTS notify_following_posts boolean NOT NULL DEFAULT true;

-- Allow new notification types via updated notification_enabled
CREATE OR REPLACE FUNCTION public.notification_enabled(_user_id uuid, _type text)
 RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v_pref public.notification_preferences%ROWTYPE;
BEGIN
  SELECT * INTO v_pref FROM public.notification_preferences WHERE user_id = _user_id;
  IF NOT FOUND THEN RETURN true; END IF;
  RETURN CASE _type
    WHEN 'like' THEN v_pref.notify_likes
    WHEN 'comment' THEN v_pref.notify_comments
    WHEN 'repost' THEN v_pref.notify_reposts
    WHEN 'follow' THEN v_pref.notify_follows
    WHEN 'mention' THEN v_pref.notify_mentions
    WHEN 'announcement_like' THEN v_pref.notify_likes
    WHEN 'announcement_comment' THEN v_pref.notify_comments
    WHEN 'announcement_repost' THEN v_pref.notify_reposts
    WHEN 'post_from_following' THEN v_pref.notify_following_posts
    ELSE true
  END;
END;
$function$;

-- Triggers for announcement interactions
CREATE OR REPLACE FUNCTION public.notify_announcement_like()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE owner_id uuid;
BEGIN
  SELECT user_id INTO owner_id FROM public.announcements WHERE id = NEW.announcement_id;
  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND public.notification_enabled(owner_id,'announcement_like') THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, announcement_id)
    VALUES (owner_id, NEW.user_id, 'announcement_like', NEW.announcement_id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_announcement_like ON public.announcement_likes;
CREATE TRIGGER trg_notify_announcement_like
AFTER INSERT ON public.announcement_likes
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_like();

CREATE OR REPLACE FUNCTION public.notify_announcement_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE owner_id uuid;
BEGIN
  SELECT user_id INTO owner_id FROM public.announcements WHERE id = NEW.announcement_id;
  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND public.notification_enabled(owner_id,'announcement_comment') THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, announcement_id, comment_id)
    VALUES (owner_id, NEW.user_id, 'announcement_comment', NEW.announcement_id, NEW.id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_announcement_comment ON public.announcement_comments;
CREATE TRIGGER trg_notify_announcement_comment
AFTER INSERT ON public.announcement_comments
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_comment();

CREATE OR REPLACE FUNCTION public.notify_announcement_repost()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE owner_id uuid;
BEGIN
  SELECT user_id INTO owner_id FROM public.announcements WHERE id = NEW.announcement_id;
  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND public.notification_enabled(owner_id,'announcement_repost') THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, announcement_id)
    VALUES (owner_id, NEW.user_id, 'announcement_repost', NEW.announcement_id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_announcement_repost ON public.announcement_reposts;
CREATE TRIGGER trg_notify_announcement_repost
AFTER INSERT ON public.announcement_reposts
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_repost();

-- Notify followers on new post
CREATE OR REPLACE FUNCTION public.notify_following_post()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.repost_of IS NOT NULL THEN
    RETURN NEW; -- only original posts
  END IF;
  INSERT INTO public.notifications (recipient_id, actor_id, type, post_id)
  SELECT f.follower_id, NEW.user_id, 'post_from_following', NEW.id
  FROM public.follows f
  WHERE f.following_id = NEW.user_id
    AND f.follower_id <> NEW.user_id
    AND public.notification_enabled(f.follower_id, 'post_from_following');
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notify_following_post ON public.posts;
CREATE TRIGGER trg_notify_following_post
AFTER INSERT ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.notify_following_post();

-- Update purge to include type-based TTL
CREATE OR REPLACE FUNCTION public.purge_old_notifications()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer; m integer;
BEGIN
  DELETE FROM public.notifications
  WHERE read = true AND created_at < now() - interval '30 days';
  GET DIAGNOSTICS n = ROW_COUNT;

  DELETE FROM public.notifications
  WHERE type = 'post_from_following'
    AND ((read = true AND created_at < now() - interval '7 days')
      OR (read = false AND created_at < now() - interval '14 days'));
  GET DIAGNOSTICS m = ROW_COUNT;

  RETURN n + m;
END $$;
