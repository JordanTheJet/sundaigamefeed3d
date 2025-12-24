import { supabase } from '../lib/supabase';

export interface PublishData {
  code: string;
  metadata: {
    instruction: string;
    duration: 4 | 8;
    tags: string[];
  };
  assets?: File[];
  forkedFrom?: string;
}

export async function publishGame(data: PublishData): Promise<string> {
  const { data: result, error } = await supabase.functions.invoke('publish', {
    body: {
      code: data.code,
      metadata: data.metadata,
      forkedFrom: data.forkedFrom
    }
  });

  if (error) {
    throw new Error(error.message || 'Failed to publish game');
  }

  // TODO: require creators to playtest (win AND lose) before allowing publish.
  return result.gameId;
}

export async function validateCode(code: string): Promise<{
  isValid: boolean;
  errors: string[];
  warnings: string[];
}> {
  const { data, error } = await supabase.functions.invoke('validate', {
    body: { code }
  });

  if (error) {
    throw new Error(error.message || 'Validation failed');
  }

  return data;
}
