-- Migration: increment likes directly on game_stats (no likes table dependency)
-- Adds an increment_like function that bumps game_stats.likes and returns the total.

create or replace function increment_like(
  p_game_id uuid,
  p_delta integer default 1
)
returns jsonb as $$
declare
  v_total integer;
begin
  -- Upsert and increment likes
  insert into public.game_stats (game_id, plays, passes, likes)
  values (p_game_id, 0, 0, greatest(0, p_delta))
  on conflict (game_id) do update
    set likes = greatest(0, public.game_stats.likes + p_delta),
        updated_at = now()
  returning likes into v_total;

  return jsonb_build_object(
    'totalLikes', coalesce(v_total, 0)
  );
end;
$$ language plpgsql security definer;
