-- Users (extends Supabase auth.users)
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Games
CREATE TABLE public.games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID REFERENCES public.profiles NOT NULL,

  -- Metadata
  instruction TEXT NOT NULL CHECK (length(instruction) <= 12),
  duration SMALLINT NOT NULL CHECK (duration IN (4, 8)),
  tags TEXT[] DEFAULT '{}',

  -- Code (stored in R2, reference here)
  code_path TEXT NOT NULL,
  code_hash TEXT NOT NULL,

  -- Lineage
  forked_from UUID REFERENCES public.games,

  -- Status
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'removed')),

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Game Stats (materialized for performance)
CREATE TABLE public.game_stats (
  game_id UUID REFERENCES public.games PRIMARY KEY,
  plays INTEGER DEFAULT 0,
  passes INTEGER DEFAULT 0,
  pass_rate NUMERIC(5,4) GENERATED ALWAYS AS (
    CASE WHEN plays > 0 THEN passes::numeric / plays ELSE 0 END
  ) STORED,
  likes INTEGER DEFAULT 0,
  forks INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Play Sessions
CREATE TABLE public.play_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles,
  game_id UUID REFERENCES public.games NOT NULL,

  passed BOOLEAN NOT NULL,
  score INTEGER NOT NULL,
  speed_multiplier NUMERIC(3,2) NOT NULL,
  time_elapsed NUMERIC(5,2) NOT NULL,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Likes
CREATE TABLE public.likes (
  user_id UUID REFERENCES public.profiles,
  game_id UUID REFERENCES public.games,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, game_id)
);

-- Follows
CREATE TABLE public.follows (
  follower_id UUID REFERENCES public.profiles,
  following_id UUID REFERENCES public.profiles,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id)
);

-- Indexes
CREATE INDEX idx_games_creator ON public.games(creator_id);
CREATE INDEX idx_games_published ON public.games(published_at DESC) WHERE status = 'published';
CREATE INDEX idx_game_stats_trending ON public.game_stats(plays DESC, pass_rate DESC);
CREATE INDEX idx_play_sessions_game ON public.play_sessions(game_id, created_at DESC);
CREATE INDEX idx_play_sessions_user ON public.play_sessions(user_id, created_at DESC);

-- Enable Row Level Security
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.play_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Profiles are viewable by everyone" ON public.profiles
  FOR SELECT USING (true);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- Games policies
CREATE POLICY "Published games are viewable by everyone" ON public.games
  FOR SELECT USING (status = 'published' OR creator_id = auth.uid());

CREATE POLICY "Users can create games" ON public.games
  FOR INSERT WITH CHECK (auth.uid() = creator_id);

CREATE POLICY "Users can update own games" ON public.games
  FOR UPDATE USING (auth.uid() = creator_id);

-- Game stats policies
CREATE POLICY "Game stats are viewable by everyone" ON public.game_stats
  FOR SELECT USING (true);

-- Play sessions policies
CREATE POLICY "Users can view own sessions" ON public.play_sessions
  FOR SELECT USING (user_id = auth.uid());

CREATE POLICY "Users can create sessions" ON public.play_sessions
  FOR INSERT WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Likes policies
CREATE POLICY "Likes are viewable by everyone" ON public.likes
  FOR SELECT USING (true);

CREATE POLICY "Users can manage own likes" ON public.likes
  FOR ALL USING (user_id = auth.uid());

-- Follows policies
CREATE POLICY "Follows are viewable by everyone" ON public.follows
  FOR SELECT USING (true);

CREATE POLICY "Users can manage own follows" ON public.follows
  FOR ALL USING (follower_id = auth.uid());

-- Feed function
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
  created_at TIMESTAMPTZ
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
      'likes', gs.likes
    ) as stats,
    g.created_at
  FROM public.games g
  JOIN public.profiles p ON g.creator_id = p.id
  JOIN public.game_stats gs ON g.id = gs.game_id
  WHERE g.status = 'published'
  ORDER BY
    -- Mix trending + new + followed creators
    CASE
      WHEN g.published_at > NOW() - INTERVAL '24 hours' THEN gs.plays * 2
      ELSE gs.plays
    END DESC,
    g.published_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$ LANGUAGE plpgsql;

-- Function to record play session and update stats
CREATE OR REPLACE FUNCTION record_play_session(
  p_user_id UUID,
  p_game_id UUID,
  p_passed BOOLEAN,
  p_score INTEGER,
  p_speed_multiplier NUMERIC,
  p_time_elapsed NUMERIC
)
RETURNS UUID AS $$
DECLARE
  session_id UUID;
BEGIN
  -- Insert play session
  INSERT INTO public.play_sessions (user_id, game_id, passed, score, speed_multiplier, time_elapsed)
  VALUES (p_user_id, p_game_id, p_passed, p_score, p_speed_multiplier, p_time_elapsed)
  RETURNING id INTO session_id;

  -- Update game stats
  UPDATE public.game_stats
  SET
    plays = plays + 1,
    passes = passes + CASE WHEN p_passed THEN 1 ELSE 0 END,
    updated_at = NOW()
  WHERE game_id = p_game_id;

  RETURN session_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to create game_stats when game is created
CREATE OR REPLACE FUNCTION create_game_stats()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.game_stats (game_id) VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_game_created
  AFTER INSERT ON public.games
  FOR EACH ROW
  EXECUTE FUNCTION create_game_stats();

-- Trigger to create profile when user signs up
CREATE OR REPLACE FUNCTION create_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, 'user_' || substr(NEW.id::text, 1, 8));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION create_profile();
