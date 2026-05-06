-- 1) Add onboarding_completed flag to profiles
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

-- Existing users who already have company filled are considered onboarded
UPDATE public.profiles
SET onboarding_completed = true
WHERE company IS NOT NULL AND length(trim(company)) > 0;

-- 2) Update get_feed: stronger recency weight (24h half-life exponential decay)
CREATE OR REPLACE FUNCTION public.get_feed(_user_id uuid, _mode text DEFAULT 'for_you'::text, _limit integer DEFAULT 100)
RETURNS TABLE(id uuid, user_id uuid, content text, media jsonb, repost_of uuid, created_at timestamp with time zone, score numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
      -- Strong recency: exponential decay with 24h half-life, multiplied by 30
      -- t=0h: 30 pts | t=24h: 15 pts | t=48h: 7.5 pts | t=72h: 3.75 pts
      30 * power(0.5, b.hours_old / 24.0)
      -- Engagement (lower weight so freshness dominates)
      + (b.like_count * 0.5 + b.comment_count * 1.5 + b.repost_count * 2.5)
      -- Following boost
      + CASE WHEN b.is_following THEN 8 ELSE 0 END
      -- Tiny self boost
      + CASE WHEN b.user_id = _user_id THEN 1 ELSE 0 END
    )::numeric AS score
  FROM base b
  ORDER BY score DESC, b.created_at DESC
  LIMIT _limit;
$function$;