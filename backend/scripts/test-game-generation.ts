/**
 * Test/Eval system for AI-generated games
 *
 * Usage:
 *   npx ts-node scripts/test-game-generation.ts "dodge the balls"
 *   npx ts-node scripts/test-game-generation.ts --file ./test-code.js
 *
 * This script validates generated game code for common issues.
 */

const REQUIRED_PATTERNS = {
  metadata: /export\s+const\s+metadata\s*=/,
  classDeclaration: /export\s+default\s+class\s+\w+\s+extends\s+Microgame3D/,
  setupMethod: /setup\s*\(\s*\)/,
  tickMethod: /tick\s*\(\s*delta\s*\)/,
  cleanupMethod: /cleanup\s*\(\s*\)/,
};

const MOVEMENT_PATTERNS = {
  positionUpdate: /position\s*\.\s*[xyz]\s*[+\-*\/]?=/,
  velocityUsage: /velocity|vx|vy|speed/i,
  deltaUsage: /\*\s*delta|\*\s*this\.speedMultiplier/,
};

const WIN_LOSE_PATTERNS = {
  addScore: /this\.addScore\s*\(\s*\d+\s*\)/,
  setOutcome: /this\.setOutcome\s*\(\s*\)/,
};

const COMMON_ERRORS = {
  gameEndedProperty: {
    pattern: /^\s*gameEnded\s*[=;]/m,
    message: 'Uses reserved property "gameEnded" - should use "isGameOver" instead',
  },
  babylonVector3: {
    pattern: /BABYLON\.Vector3|new\s+Vector3\s*\(/,
    message: 'Uses BABYLON.Vector3 - should use plain objects like { x: 100, y: 50 }',
  },
  positionSet: {
    pattern: /\.position\.set\s*\(/,
    message: 'Uses position.set() - should use individual assignments: mesh.position.x = X',
  },
  missingZ: {
    pattern: /position\s*=\s*new\s+BABYLON\.Vector3\s*\([^)]+\)/,
    message: 'May be missing Z=0 for 2.5D positioning',
  },
  staticObjects: {
    // Check if tick() has no position updates
    check: (code: string) => {
      const tickMatch = code.match(/tick\s*\([^)]*\)\s*\{([\s\S]*?)\n\s{2}\}/);
      if (tickMatch) {
        const tickBody = tickMatch[1];
        const hasMovement = /position\s*\.\s*[xyz]\s*[+\-]?=/.test(tickBody);
        const hasVelocity = /\+=.*velocity|\+=.*vx|\+=.*vy/i.test(tickBody);
        return !hasMovement && !hasVelocity;
      }
      return false;
    },
    message: 'tick() has no movement code - objects will be static!',
  },
  noSpeedMultiplier: {
    check: (code: string) => {
      const tickMatch = code.match(/tick\s*\([^)]*\)\s*\{([\s\S]*?)\n\s{2}\}/);
      if (tickMatch) {
        const tickBody = tickMatch[1];
        const hasMovement = /position\s*\.\s*[xyz]\s*[+\-]?=/.test(tickBody);
        const hasSpeedMult = /speedMultiplier/.test(tickBody);
        return hasMovement && !hasSpeedMult;
      }
      return false;
    },
    message: 'Movement without speedMultiplier - game won\'t scale with difficulty',
  },
};

interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  score: number;  // 0-100
}

function validateGameCode(code: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let score = 100;

  // Check required patterns
  for (const [name, pattern] of Object.entries(REQUIRED_PATTERNS)) {
    if (!pattern.test(code)) {
      errors.push(`Missing required: ${name}`);
      score -= 20;
    }
  }

  // Check for movement in tick
  let hasMovement = false;
  for (const [name, pattern] of Object.entries(MOVEMENT_PATTERNS)) {
    if (pattern.test(code)) {
      hasMovement = true;
      break;
    }
  }
  if (!hasMovement) {
    errors.push('No movement patterns found - game will be static!');
    score -= 30;
  }

  // Check win/lose conditions
  if (!WIN_LOSE_PATTERNS.addScore.test(code)) {
    warnings.push('No addScore() call found - game may not be winnable');
    score -= 10;
  }
  if (!WIN_LOSE_PATTERNS.setOutcome.test(code)) {
    errors.push('No setOutcome() call - game will never end');
    score -= 20;
  }

  // Check common errors
  for (const [name, errorCheck] of Object.entries(COMMON_ERRORS)) {
    if ('pattern' in errorCheck) {
      if (errorCheck.pattern.test(code)) {
        errors.push(errorCheck.message);
        score -= 15;
      }
    } else if ('check' in errorCheck) {
      if (errorCheck.check(code)) {
        errors.push(errorCheck.message);
        score -= 25;
      }
    }
  }

  // Check balanced braces
  const openBraces = (code.match(/\{/g) || []).length;
  const closeBraces = (code.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    errors.push(`Unbalanced braces: ${openBraces} open, ${closeBraces} close`);
    score -= 30;
  }

  // Check for position Z=0 (for 2.5D)
  const positionAssignments = code.match(/position\.[xy]\s*=/g) || [];
  const positionZAssignments = code.match(/position\.z\s*=\s*0/g) || [];
  if (positionAssignments.length > 0 && positionZAssignments.length === 0) {
    warnings.push('Setting position.x/y but no position.z = 0 found - objects may be invisible');
    score -= 5;
  }

  // Validate JavaScript syntax
  try {
    const codeForValidation = code
      .replace(/export\s+default\s+class/g, 'class')
      .replace(/export\s+const/g, 'const')
      .replace(/export\s*\{[^}]*\}/g, '');
    new Function(codeForValidation);
  } catch (e: any) {
    errors.push(`JavaScript syntax error: ${e.message}`);
    score -= 40;
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    score: Math.max(0, score),
  };
}

// Example test cases
const TEST_PROMPTS = [
  'dodge bouncing balls',
  'tap the targets',
  'catch falling stars',
  'avoid the obstacles',
  'collect coins',
];

// CLI interface
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    console.log('Usage:');
    console.log('  npx ts-node scripts/test-game-generation.ts "your game prompt"');
    console.log('  npx ts-node scripts/test-game-generation.ts --file ./code.js');
    console.log('  npx ts-node scripts/test-game-generation.ts --validate "code string"');
    process.exit(1);
  }

  if (args[0] === '--file') {
    // Read from file
    const fs = await import('fs');
    const code = fs.readFileSync(args[1], 'utf-8');
    const result = validateGameCode(code);
    printResult(result);
  } else if (args[0] === '--validate') {
    // Validate inline code
    const code = args[1];
    const result = validateGameCode(code);
    printResult(result);
  } else {
    // Generate and validate
    const prompt = args.join(' ');
    console.log(`\n🎮 Testing game generation for: "${prompt}"\n`);

    // Call the generate-game function
    const SUPABASE_URL = process.env.SUPABASE_URL || 'https://sinkvozuwpbrdehwwosv.supabase.co';
    const response = await fetch(`${SUPABASE_URL}/functions/v1/generate-game`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.SUPABASE_ANON_KEY || ''}`,
      },
      body: JSON.stringify({ prompt }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('❌ Generation failed:', error);
      process.exit(1);
    }

    const data = await response.json();
    console.log('Generated game:', data.gameId);
    console.log('Instruction:', data.instruction);

    if (data.code) {
      const result = validateGameCode(data.code);
      printResult(result);

      // Save for inspection
      const fs = await import('fs');
      fs.writeFileSync('./last-generated-game.js', data.code);
      console.log('\n💾 Code saved to: ./last-generated-game.js');
    }
  }
}

function printResult(result: ValidationResult) {
  console.log('\n' + '='.repeat(50));
  console.log(`Score: ${result.score}/100 ${result.valid ? '✅' : '❌'}`);
  console.log('='.repeat(50));

  if (result.errors.length > 0) {
    console.log('\n❌ ERRORS:');
    result.errors.forEach(e => console.log(`   • ${e}`));
  }

  if (result.warnings.length > 0) {
    console.log('\n⚠️  WARNINGS:');
    result.warnings.forEach(w => console.log(`   • ${w}`));
  }

  if (result.valid) {
    console.log('\n✅ Game code looks valid!');
  } else {
    console.log('\n❌ Game has issues that need fixing');
  }
}

// Export for use as module
export { validateGameCode, ValidationResult };

// Run CLI
main().catch(console.error);
