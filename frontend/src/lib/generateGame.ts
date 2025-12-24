import { supabase } from './supabase';

export interface GeneratedGame {
  gameId: string;
  instruction: string;
  duration: 4 | 8;
  tags: string[];
  codeUrl: string;
  code: string;
}

export async function generateGame(prompt: string): Promise<GeneratedGame> {
  const { data: userData } = await supabase.auth.getUser();

  const { data, error } = await supabase.functions.invoke('generate-game', {
    body: {
      prompt,
      userId: userData?.user?.id
    }
  });

  if (error) {
    throw new Error(error.message || 'Failed to generate game');
  }

  return data as GeneratedGame;
}
