import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    )

    // Verify user is authenticated
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      throw new Error('Authentication required')
    }

    const { code, metadata, forkedFrom } = await req.json()

    // Validate required fields
    if (!code || !metadata?.instruction || !metadata?.duration) {
      throw new Error('Code, instruction, and duration are required')
    }

    // Generate code hash
    const encoder = new TextEncoder()
    const data = encoder.encode(code)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    const codeHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

    // Generate game ID
    const gameId = crypto.randomUUID()
    const codePath = `games/${gameId}/main.js`

    // Upload code to storage (R2 via Supabase Storage)
    const { error: uploadError } = await supabase.storage
      .from('game_code')
      .upload(codePath, code, {
        contentType: 'application/javascript',
        cacheControl: '31536000',
      })

    if (uploadError) {
      throw new Error(`Failed to upload code: ${uploadError.message}`)
    }

    // Create game record
    const { data: game, error: insertError } = await supabase
      .from('games')
      .insert({
        id: gameId,
        creator_id: user.id,
        instruction: metadata.instruction.substring(0, 12).toUpperCase(),
        duration: metadata.duration,
        tags: metadata.tags || [],
        code_path: codePath,
        code_hash: codeHash,
        forked_from: forkedFrom || null,
        status: 'published',
        published_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (insertError) {
      // Clean up uploaded code on failure
      await supabase.storage.from('game_code').remove([codePath])
      throw new Error(`Failed to create game: ${insertError.message}`)
    }

    return new Response(JSON.stringify({ gameId: game.id }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
