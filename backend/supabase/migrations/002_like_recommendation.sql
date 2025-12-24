-- Migration: Like-based recommendation system
-- Adds toggle_like function and updates feed algorithm to prioritize games by like ratio

-- Function to toggle like (add if not exists, remove if exists)
CREATE OR REPLACE FUNCTION toggle_like(
  p_user_id UUID,
  p_game_id UUID
)
RETURNS JSONB AS $$
DECLARE
  v_liked BOOLEAN;
  v_total_likes INTEGER;
BEGIN
  -- Ensure a profile exists for this user (anonymous or otherwise)
  INSERT INTO public.profiles (id, username)
  VALUES (p_user_id, concat('user_', left(p_user_id::text, 8)))
  ON CONFLICT (id) DO NOTHING;

  -- Check if already liked
  IF EXISTS (SELECT 1 FROM public.likes WHERE user_id = p_user_id AND game_id = p_game_id) THEN
    -- Remove like
    DELETE FROM public.likes WHERE user_id = p_user_id AND game_id = p_game_id;
    v_liked := FALSE;

    -- Decrement likes count
    UPDATE public.game_stats
    SET likes = GREATEST(0, likes - 1), updated_at = NOW()
    WHERE game_id = p_game_id;
  ELSE
    -- Add like
    INSERT INTO public.likes (user_id, game_id) VALUES (p_user_id, p_game_id);
    v_liked := TRUE;

    -- Increment likes count
    UPDATE public.game_stats
    SET likes = likes + 1, updated_at = NOW()
    WHERE game_id = p_game_id;
  END IF;

  -- Get updated total likes
  SELECT likes INTO v_total_likes FROM public.game_stats WHERE game_id = p_game_id;

  RETURN jsonb_build_object(
    'liked', v_liked,
    'totalLikes', COALESCE(v_total_likes, 0)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user has liked a game
CREATE OR REPLACE FUNCTION check_user_liked(
  p_user_id UUID,
  p_game_id UUID
)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.likes WHERE user_id = p_user_id AND game_id = p_game_id);
END;
$$ LANGUAGE plpgsql;

-- Drop the existing get_feed function to change return type
DROP FUNCTION IF EXISTS get_feed(UUID, INTEGER, INTEGER);

-- Update the get_feed function to use like ratio for recommendations
CREATE OR REPLACE FUNCTION get_feed(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 10,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  instruction TEXT,
  duration SMALLINT,
  creator JSONB,
  stats JSONB,
  created_at TIMESTAMPTZ,
  user_liked BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    g.id,
    g.instruction,
    g.duration,
    jsonb_build_object(
      'id', p.id,
      'username', p.username
    ) as creator,
    jsonb_build_object(
      'plays', gs.plays,
      'passRate', gs.pass_rate,
      'likes', gs.likes,
      'likeRatio', CASE
        WHEN gs.plays > 0 THEN ROUND((gs.likes::numeric / gs.plays) * 100, 1)
        ELSE 0
      END
    ) as stats,
    g.created_at,
    CASE
      WHEN p_user_id IS NOT NULL THEN
        EXISTS (SELECT 1 FROM public.likes l WHERE l.user_id = p_user_id AND l.game_id = g.id)
      ELSE FALSE
    END as user_liked
  FROM public.games g
  JOIN public.profiles p ON g.creator_id = p.id
  LEFT JOIN public.game_stats gs ON g.id = gs.game_id
  WHERE g.status = 'published'
  ORDER BY
    -- Primary: Like ratio (likes/plays) for games with enough plays
    CASE
      WHEN gs.plays >= 5 THEN (gs.likes::numeric / gs.plays) * 100
      ELSE 0
    END DESC,
    -- Secondary: Recent games get a boost
    CASE
      WHEN g.published_at > NOW() - INTERVAL '24 hours' THEN 50
      WHEN g.published_at > NOW() - INTERVAL '7 days' THEN 25
      ELSE 0
    END DESC,
    -- Tertiary: Total likes for tiebreakers
    gs.likes DESC,
    -- Finally: Newest first
    g.published_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql;

-- Index for faster like ratio calculations
CREATE INDEX IF NOT EXISTS idx_game_stats_like_ratio
ON public.game_stats((CASE WHEN plays > 0 THEN likes::numeric / plays ELSE 0 END) DESC);
