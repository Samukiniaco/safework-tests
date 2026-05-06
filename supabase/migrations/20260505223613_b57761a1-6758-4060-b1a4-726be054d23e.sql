
-- Cascade cleanup for announcements
CREATE OR REPLACE FUNCTION public.cleanup_announcement_relations()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.announcement_likes WHERE announcement_id = OLD.id;
  DELETE FROM public.announcement_comments WHERE announcement_id = OLD.id;
  DELETE FROM public.announcement_reposts WHERE announcement_id = OLD.id;
  DELETE FROM public.notifications WHERE announcement_id = OLD.id;
  RETURN OLD;
END $$;

DROP TRIGGER IF EXISTS trg_cleanup_announcement_relations ON public.announcements;
CREATE TRIGGER trg_cleanup_announcement_relations
BEFORE DELETE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.cleanup_announcement_relations();

-- Notification triggers (recreate idempotently)
DROP TRIGGER IF EXISTS trg_notify_post_like ON public.post_likes;
CREATE TRIGGER trg_notify_post_like AFTER INSERT ON public.post_likes
FOR EACH ROW EXECUTE FUNCTION public.notify_post_like();

DROP TRIGGER IF EXISTS trg_notify_post_comment ON public.comments;
CREATE TRIGGER trg_notify_post_comment AFTER INSERT ON public.comments
FOR EACH ROW EXECUTE FUNCTION public.notify_post_comment();

DROP TRIGGER IF EXISTS trg_notify_post_repost ON public.post_reposts;
CREATE TRIGGER trg_notify_post_repost AFTER INSERT ON public.post_reposts
FOR EACH ROW EXECUTE FUNCTION public.notify_post_repost();

DROP TRIGGER IF EXISTS trg_handle_follow_change ON public.follows;
CREATE TRIGGER trg_handle_follow_change AFTER INSERT OR DELETE ON public.follows
FOR EACH ROW EXECUTE FUNCTION public.handle_follow_change();

DROP TRIGGER IF EXISTS trg_notify_following_post ON public.posts;
CREATE TRIGGER trg_notify_following_post AFTER INSERT ON public.posts
FOR EACH ROW EXECUTE FUNCTION public.notify_following_post();

DROP TRIGGER IF EXISTS trg_notify_announcement_like ON public.announcement_likes;
CREATE TRIGGER trg_notify_announcement_like AFTER INSERT ON public.announcement_likes
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_like();

DROP TRIGGER IF EXISTS trg_notify_announcement_comment ON public.announcement_comments;
CREATE TRIGGER trg_notify_announcement_comment AFTER INSERT ON public.announcement_comments
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_comment();

DROP TRIGGER IF EXISTS trg_notify_announcement_repost ON public.announcement_reposts;
CREATE TRIGGER trg_notify_announcement_repost AFTER INSERT ON public.announcement_reposts
FOR EACH ROW EXECUTE FUNCTION public.notify_announcement_repost();
