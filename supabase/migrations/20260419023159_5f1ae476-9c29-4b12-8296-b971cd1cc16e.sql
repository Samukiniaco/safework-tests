CREATE OR REPLACE FUNCTION public.get_feed(
  _user_id uuid,
  _mode text DEFAULT 'for_you',
  _limit int DEFAULT 100
)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  content text,
  media jsonb,
  repost_of uuid,
  created_at timestamptz,
  score numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH following AS (
    SELECT following_id FROM public.follows WHERE follower_id = _user_id
  ),
  base AS (
    SELECT p.*,
      (SELECT count(*) FROM public.post_likes pl WHERE pl.post_id = p.id) AS like_count,
      (SELECT count(*) FROM public.comments c WHERE c.post_id = p.id) AS comment_count,
      (SELECT count(*) FROM public.post_reposts pr WHERE pr.post_id = p.id) AS repost_count,
      EXISTS(SELECT 1 FROM following f WHERE f.following_id = p.user_id) AS is_following,
      EXTRACT(EPOCH FROM (now() - p.created_at)) / 3600.0 AS hours_old
    FROM public.posts p
    WHERE
      CASE
        WHEN _mode = 'following' THEN p.user_id IN (SELECT following_id FROM following) OR p.user_id = _user_id
        ELSE true
      END
  )
  SELECT
    b.id, b.user_id, b.content, b.media, b.repost_of, b.created_at,
    (
      -- recency decay over ~48h
      GREATEST(0, 1 - (b.hours_old / 48.0)) * 5
      -- engagement
      + (b.like_count * 1.0 + b.comment_count * 2.0 + b.repost_count * 3.0)
      -- following boost
      + CASE WHEN b.is_following THEN 10 ELSE 0 END
      -- own posts slight boost so user sees them
      + CASE WHEN b.user_id = _user_id THEN 2 ELSE 0 END
    )::numeric AS score
  FROM base b
  ORDER BY score DESC, b.created_at DESC
  LIMIT _limit;
$$;