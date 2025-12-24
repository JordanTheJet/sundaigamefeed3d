import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
}

function validateGameCode(code: string): ValidationResult {
  const errors: string[] = []
  const warnings: string[] = []

  // 1. Check for required patterns
  if (!code.includes('extends Microgame')) {
    errors.push('Game must extend Microgame class')
  }
  if (!code.includes('setup()')) {
    errors.push('Game must implement setup() method')
  }
  if (!code.includes('tick(')) {
    errors.push('Game must implement tick(delta) method')
  }

  // 2. Check for forbidden patterns (security)
  const forbidden = [
    { pattern: /eval\s*\(/, message: 'eval() is not allowed' },
    { pattern: /Function\s*\(/, message: 'Function constructor is not allowed' },
    { pattern: /import\s*\(/, message: 'Dynamic imports are not allowed' },
    { pattern: /fetch\s*\(/, message: 'fetch() is not allowed' },
    { pattern: /XMLHttpRequest/, message: 'XMLHttpRequest is not allowed' },
    { pattern: /localStorage/, message: 'localStorage is not allowed' },
    { pattern: /sessionStorage/, message: 'sessionStorage is not allowed' },
    { pattern: /document\.cookie/, message: 'Cookie access is not allowed' },
    { pattern: /window\.open/, message: 'window.open is not allowed' },
    { pattern: /window\.location/, message: 'window.location is not allowed' },
    { pattern: /document\.write/, message: 'document.write is not allowed' },
    { pattern: /innerHTML/, message: 'innerHTML is not allowed' },
    { pattern: /outerHTML/, message: 'outerHTML is not allowed' },
  ]

  for (const { pattern, message } of forbidden) {
    if (pattern.test(code)) {
      errors.push(message)
    }
  }

  // 3. Performance warnings
  if (code.length > 50000) {
    warnings.push('Code exceeds 50KB, consider optimizing')
  }

  // 4. Check for infinite loops (basic heuristic)
  if (/while\s*\(\s*true\s*\)/.test(code) && !/break/.test(code)) {
    warnings.push('Potential infinite loop detected')
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { code } = await req.json()

    if (!code || typeof code !== 'string') {
      throw new Error('Code is required')
    }

    const result = validateGameCode(code)

    return new Response(JSON.stringify(result), {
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
