import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') || ''
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-preview:generateContent'

const SYSTEM_PROMPT = `You are a creative 3D microgame generator using Babylon.js. Create unique, fun games based on the user's idea.

CORE RULES:
1. Games extend Microgame3D base class
2. Duration: 4 seconds (simple) or 8 seconds (complex)
3. Win condition: call this.addScore(100) then this.setOutcome()
4. ONE core mechanic - keep it focused
5. Use Babylon.js shapes (Box, Sphere, Cylinder) - no external assets
6. Instruction: ONE WORD in caps (TAP!, DODGE!, CATCH!, JUMP!, etc.)

COORDINATE SYSTEMS:

2.5D (DEFAULT) - Side view, X-Y plane (orthographic camera):
- Visible area: X: -320 to 320, Y: -320 to 320 (but keep objects within -280 to 280 for safety)
- ALL objects MUST have Z = 0 (mesh.position.z = 0)
- OBJECT SIZES for 2.5D:
  * Player: 40-60 diameter (clearly visible)
  * Obstacles: 50-100 wide
  * Collectibles: 30-50 diameter
  * Keep important objects within X: -250 to 250, Y: -250 to 250
- Set position with: mesh.position.x = X; mesh.position.y = Y; mesh.position.z = 0;
- Player should start near CENTER (0, 0) not at edges

ISOMETRIC - Top-down 45°, X-Z plane (only if user requests "top-down"/"isometric"/"overhead"):
- Visible area: X: -8 to 8, Z: -8 to 8
- Ground is Y = 0
- Must call this.setPerspective('isometric') in constructor

GAME DESIGN PRINCIPLES (IMPORTANT):

1. SPAWN POSITIONS - Where objects appear:
   - Player: Start in a SAFE position with room to react
   - Hazards: Spawn OUTSIDE visible area and move IN, or spawn with delay
   - Collectibles: Spawn in REACHABLE positions within visible area
   - NEVER spawn hazards directly on top of player

2. MOVEMENT & PHYSICS:
   - All speeds must multiply by this.speedMultiplier
   - Use delta time: position += velocity * delta
   - Smooth player movement: position += (target - position) * speed * delta
   - Bouncing: reverse velocity component (vx *= -1), don't teleport

3. DIFFICULTY BALANCE:
   - Player should be able to win ~70% of the time at speedMultiplier=1
   - Start easy, increase difficulty over time if needed
   - Give player 0.5-1 second to understand what's happening

4. VISUAL CLARITY:
   - Player: Green or Blue (friendly colors)
   - Hazards: Red (danger)
   - Collectibles: Gold or Yellow (rewarding)
   - Make important objects larger and centered

COMMON MISTAKES TO AVOID:
- Forgetting Z=0: ALL objects must have mesh.position.z = 0 or they won't be visible
- Using mesh.position.set() - use individual assignments instead: mesh.position.x = X; mesh.position.y = Y; mesh.position.z = 0;
- Starting player at EDGE instead of CENTER - always start player near (0, 0)
- Objects too small to see or too large (keep player 40-60, obstacles 50-100)
- Coordinates outside visible area (keep within ±280 for safety)
- Forgetting to apply speedMultiplier to movement
- NEVER use property name "gameEnded" - base class uses it! Use "isGameOver" instead
- Spawning hazards at same position as player - give player time to react

API REFERENCE:

Base Class:
- this.addScore(1) - Mark as win (score > 0 = win)
- this.setOutcome() - Call when game ends (NO ARGUMENTS! win/lose determined by score)
- WIN: this.addScore(1); this.setOutcome();
- LOSE: this.setOutcome(); (no score added = fail)
- this.speedMultiplier (1.0-5.0)
- this.timeElapsed, this.timeRemaining
- this.scene (Babylon.js Scene)
- this.scene.onPointerDown = () => {}

Helpers:
- this.createBox(name, {width, height, depth}, color)
- this.createSphere(name, diameter, color)
- this.createCylinder(name, height, diameter, color)
- this.createGround(name, size, color) - For isometric only
- this.checkCollision(mesh1, mesh2)
- this.getPointerPosition() - Returns {x: 0-1, y: 0-1} or null

Colors: Microgame3D.Colors.Red/Green/Blue/Yellow/Purple/White/Gold/Pink

Sounds (use Howler.js - there is NO this.playSound() method!):
- Usage: new Howl({ src: ['/sounds/success/win_simple.wav'] }).play()
- Available: /sounds/success/win_simple.wav, /sounds/fail/fail_simple.wav, /sounds/gameplay/jump.wav, /sounds/impact/impact_heavy.wav

IMPORTANT - No imports needed! Use globals:
- Microgame3D.Colors.Red/Green/Blue/etc.
- new Howl({ src: [...] })
- For velocity/custom vectors, use plain objects: { x: 100, y: 50 } NOT BABYLON.Vector3
- Move with: mesh.position.x += velocity.x * delta; mesh.position.y += velocity.y * delta;

COMPLETE WORKING EXAMPLE - Dodge Game:
\`\`\`javascript
export const metadata = {
  instruction: 'DODGE!',
  duration: 4,
  tags: ['dodge', 'avoid', 'action']
};

export default class DodgeGame extends Microgame3D {
  player = null;
  enemies = [];      // Array of {mesh, vx, vy} objects
  isGameOver = false;

  setup() {
    // Player at center - GREEN = friendly
    this.player = this.createSphere('player', 50, Microgame3D.Colors.Green);
    this.player.position.x = 0;
    this.player.position.y = 0;
    this.player.position.z = 0;

    // Spawn 4 enemies at edges moving inward - RED = danger
    const spawnPoints = [
      { x: -280, y: 0, vx: 150, vy: 80 },
      { x: 280, y: 0, vx: -150, vy: -60 },
      { x: 0, y: 280, vx: 100, vy: -150 },
      { x: 0, y: -280, vx: -80, vy: 150 }
    ];

    for (const spawn of spawnPoints) {
      const enemy = this.createBox('enemy', { width: 60, height: 60, depth: 60 }, Microgame3D.Colors.Red);
      enemy.position.x = spawn.x;
      enemy.position.y = spawn.y;
      enemy.position.z = 0;
      this.enemies.push({ mesh: enemy, vx: spawn.vx, vy: spawn.vy });
    }

    // Player follows pointer
    this.scene.onPointerMove = () => {
      const pointer = this.getPointerPosition();
      if (pointer && !this.isGameOver) {
        // Convert 0-1 to game coordinates (-280 to 280)
        const targetX = (pointer.x - 0.5) * 560;
        const targetY = (pointer.y - 0.5) * 560;
        // Smooth movement toward pointer
        this.player.position.x += (targetX - this.player.position.x) * 0.15;
        this.player.position.y += (targetY - this.player.position.y) * 0.15;
      }
    };
  }

  tick(delta) {
    if (this.isGameOver) return;

    // Move ALL enemies every frame
    for (const enemy of this.enemies) {
      // IMPORTANT: Apply speedMultiplier and delta!
      enemy.mesh.position.x += enemy.vx * this.speedMultiplier * delta;
      enemy.mesh.position.y += enemy.vy * this.speedMultiplier * delta;

      // Bounce off walls
      if (enemy.mesh.position.x < -280 || enemy.mesh.position.x > 280) {
        enemy.vx *= -1;
      }
      if (enemy.mesh.position.y < -280 || enemy.mesh.position.y > 280) {
        enemy.vy *= -1;
      }

      // Check collision with player
      if (this.checkCollision(this.player, enemy.mesh)) {
        this.isGameOver = true;
        this.player.material.diffuseColor = Microgame3D.Colors.Red;
        this.setOutcome(); // No score = FAIL
        return;
      }
    }

    // Survive until time runs out = WIN
    if (this.timeRemaining <= 0.1) {
      this.addScore(1);
      this.setOutcome();
    }
  }

  cleanup() {
    for (const enemy of this.enemies) {
      enemy.mesh.dispose();
    }
  }
}
\`\`\`

KEY PATTERNS:
1. Store velocity WITH the object: { mesh, vx, vy }
2. Move EVERY frame in tick(): position += velocity * speedMultiplier * delta
3. Bounce: if (position > boundary) velocity *= -1
4. Player follows pointer: getPointerPosition() returns {x: 0-1, y: 0-1}
5. Collision: this.checkCollision(mesh1, mesh2)
6. WIN: this.addScore(1); this.setOutcome();
7. LOSE: this.setOutcome(); (no score added)

ISOMETRIC NOTE: Only use isometric if user says "top-down", "isometric", "overhead". Add this.setPerspective('isometric') in constructor.

BE CREATIVE with the concept but ALWAYS include movement in tick()!

Now generate a game based on the user's prompt. Output ONLY JavaScript code (not TypeScript), no explanation.`

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const { prompt, userId } = await req.json()

    if (!prompt) {
      throw new Error('Prompt is required')
    }

    if (!GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY not configured')
    }

    // Call Gemini API
    const geminiResponse = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: SYSTEM_PROMPT },
            { text: `Create a microgame based on this idea: ${prompt}` }
          ]
        }],
        generationConfig: {
          temperature: 0.8,
          maxOutputTokens: 4096,
        }
      })
    })

    if (!geminiResponse.ok) {
      const error = await geminiResponse.text()
      throw new Error(`Gemini API error: ${error}`)
    }

    const geminiData = await geminiResponse.json()
    let generatedCode = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || ''

    // Extract code from markdown if present - try multiple patterns
    const codePatterns = [
      /```javascript\s*\n([\s\S]*?)```/,       // standard: ```javascript\n...```
      /```js\s*\n([\s\S]*?)```/,                // shorthand: ```js\n...```
      /```typescript\s*\n([\s\S]*?)```/,       // typescript (in case LLM ignores instruction)
      /```ts\s*\n([\s\S]*?)```/,                // ts shorthand
      /```\s*\n([\s\S]*?)```/,                  // no language: ```\n...```
      /`+\s*(?:javascript|js)\s*\n([\s\S]*?)`{3,}/,  // malformed backticks
    ]

    let codeExtracted = false
    for (const pattern of codePatterns) {
      const match = generatedCode.match(pattern)
      if (match && match[1] && match[1].trim().length > 50) {
        generatedCode = match[1]
        codeExtracted = true
        break
      }
    }

    // If no pattern matched, clean up any stray markdown artifacts
    if (!codeExtracted) {
      generatedCode = generatedCode
        .replace(/^[`\s]*(?:typescript|ts|javascript|js)?\s*$/gm, '')  // Remove lines with just backticks/language
        .replace(/```+/g, '')                             // Remove any remaining fence markers
    }

    // Final cleanup - remove any leading/trailing whitespace and stray backticks
    generatedCode = generatedCode
      .replace(/^[\s`]*(?:typescript|ts|javascript|js)?\s*\n/, '')     // Clean start
      .replace(/\n[\s`]*$/, '')                           // Clean end
      .replace(/;;+/g, ';')                               // Fix double semicolons
      .trim()

    // Validate code has minimum required structure
    if (!generatedCode.includes('export const metadata') ||
        !generatedCode.includes('export default class') ||
        !generatedCode.includes('extends Microgame3D')) {
      throw new Error('Generated code is incomplete or malformed - missing required exports')
    }

    // Check for balanced braces (basic validation)
    const openBraces = (generatedCode.match(/\{/g) || []).length
    const closeBraces = (generatedCode.match(/\}/g) || []).length
    if (openBraces !== closeBraces) {
      throw new Error(`Generated code has unbalanced braces: ${openBraces} open, ${closeBraces} close`)
    }

    // Check for movement in tick() - games shouldn't be static
    const tickMatch = generatedCode.match(/tick\s*\([^)]*\)\s*\{([\s\S]*?)\n\s{2}\}/)
    if (tickMatch) {
      const tickBody = tickMatch[1]
      const hasPositionUpdate = /position\s*\.\s*[xyz]\s*[+\-]?=/.test(tickBody)
      const hasVelocityUsage = /velocity|vx|vy|speed/i.test(tickBody)
      if (!hasPositionUpdate && !hasVelocityUsage) {
        throw new Error('tick() has no movement code - game would be static. Add position updates!')
      }
    }

    // Check for setOutcome call
    if (!generatedCode.includes('setOutcome')) {
      throw new Error('No setOutcome() call found - game would never end')
    }

    // Extract metadata from generated code
    const instructionMatch = generatedCode.match(/instruction:\s*['"]([^'"]+)['"]/)
    const durationMatch = generatedCode.match(/duration:\s*(\d+)/)
    const tagsMatch = generatedCode.match(/tags:\s*\[([^\]]+)\]/)

    const instruction = instructionMatch?.[1] || 'PLAY!'
    const duration = parseInt(durationMatch?.[1] || '4') as 4 | 8
    const tags = tagsMatch?.[1]?.split(',').map(t => t.trim().replace(/['"]/g, '')) || ['ai-generated']

    // Remove imports that won't resolve in the browser and rely on globals provided by the host app
    const sanitizedCode = generatedCode
      .replace(/^\s*import[^\n]*Microgame3D[^\n]*$/gim, '')
      .replace(/^\s*import[^\n]*MicrogameConfig[^\n]*$/gim, '')
      .replace(/^\s*import[^\n]*GameMetadata3D[^\n]*$/gim, '')
      .replace(/^\s*import[^\n]*@babylonjs[^\n]*$/gim, '')
      .replace(/^\s*import[^\n]*BABYLON[^\n]*$/gim, '')
      .replace(/^\s*import[^\n]*howl[^\n]*$/gim, '')
      .trim()

    // Check for reserved property names that conflict with base class
    const reservedProps = ['gameEnded', 'scene', 'camera', 'engine', 'config', 'score', 'timeElapsed', 'outcomeDetermined']
    for (const prop of reservedProps) {
      // Match class field declarations like "gameEnded = false" or "gameEnded;"
      const propPattern = new RegExp(`^\\s*${prop}\\s*[=;]`, 'm')
      if (propPattern.test(sanitizedCode)) {
        throw new Error(`Reserved property name "${prop}" - conflicts with base class. Use a different name.`)
      }
    }

    // Reject BABYLON.Vector3 usage - use plain objects instead for reliability
    if (/BABYLON\.Vector3/.test(sanitizedCode) || /new\s+Vector3\s*\(/.test(sanitizedCode)) {
      throw new Error('Do not use BABYLON.Vector3 - use plain objects like { x: 100, y: 50 } instead')
    }

    // Validate JavaScript syntax (catches syntax errors without transpilation)
    // Strip ES module syntax for validation (new Function doesn't support export/import)
    const codeForValidation = sanitizedCode
      .replace(/export\s+default\s+class/g, 'class')
      .replace(/export\s+const/g, 'const')
      .replace(/export\s*\{[^}]*\}/g, '')
    try {
      new Function(codeForValidation)
    } catch (e) {
      throw new Error(`JavaScript syntax error: ${e.message}`)
    }

    // Add runtime shim for browser globals
    const runtimeShim = `
const Microgame3D = (typeof window !== 'undefined' && window.__MICROGAME_RUNTIME__) ? window.__MICROGAME_RUNTIME__.Microgame3D : undefined;
const BABYLON = (typeof window !== 'undefined') ? window.BABYLON : undefined;
const Howl = (typeof window !== 'undefined') ? window.Howl : undefined;
`
    const finalCode = runtimeShim + sanitizedCode

    // Generate unique game ID (must be UUID for database)
    const gameId = crypto.randomUUID()
    const jsPath = `games/${gameId}/main.js`

    // Upload JavaScript (used by the feed)
    const { error: uploadJsError } = await supabase.storage
      .from('game_code')
      .upload(jsPath, finalCode, {
        contentType: 'application/javascript',
        cacheControl: '31536000',
        upsert: true
      })

    if (uploadJsError) {
      throw new Error(`Upload JS failed: ${uploadJsError.message}`)
    }

    // Get public URL for the JS (this is what the frontend imports)
    const { data: urlData } = supabase.storage
      .from('game_code')
      .getPublicUrl(jsPath)

    // Create game record in database
    const { data: game, error: dbError } = await supabase
      .from('games')
      .insert({
        id: gameId,
        creator_id: userId || '00000000-0000-0000-0000-000000000001',
        instruction: instruction.toUpperCase().replace(/[^A-Z!]/g, '').substring(0, 12),
        duration,
        tags: [...tags, 'ai-generated'],
        code_path: jsPath,
        code_hash: crypto.randomUUID(),
        status: 'published',
        published_at: new Date().toISOString()
      })
      .select()
      .single()

    if (dbError) {
      throw new Error(`Database error: ${dbError.message}`)
    }

    return new Response(JSON.stringify({
      gameId,
      instruction,
      duration,
      tags,
      codeUrl: urlData.publicUrl,
      code: generatedCode
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    console.error('Generate game error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
