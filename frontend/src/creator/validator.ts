export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateGameCode(code: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Syntax check
  try {
    new Function(code);
  } catch (e) {
    errors.push(`Syntax error: ${(e as Error).message}`);
  }

  // 2. Required patterns
  if (!code.includes('extends Microgame3D')) {
    errors.push('Game must extend Microgame3D class');
  }
  if (!code.includes('setup()')) {
    errors.push('Game must implement setup() method');
  }
  if (!code.includes('tick(')) {
    errors.push('Game must implement tick(delta) method');
  }

  // 3. Forbidden patterns (security)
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
  ];

  for (const { pattern, message } of forbidden) {
    if (pattern.test(code)) {
      errors.push(message);
    }
  }

  // 4. Performance warnings
  if (code.length > 50000) {
    warnings.push('Code exceeds 50KB, consider optimizing');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}
