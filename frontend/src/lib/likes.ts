import { supabase } from './supabase';

export interface ToggleLikeResult {
  totalLikes: number;
}

export async function toggleLike(gameId: string): Promise<ToggleLikeResult> {
  const { data, error } = await supabase.rpc('increment_like', {
    p_game_id: gameId
  });

  if (error) {
    throw new Error(`Failed to toggle like: ${error.message}`);
  }

  return {
    totalLikes: data.totalLikes
  };
}
