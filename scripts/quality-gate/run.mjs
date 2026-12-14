import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkConfigs, checkDocs, checkRootCleanup, checkSyntax } from './checks.mjs';
import { measureCoverage } from './coverage.mjs';
import { runLint } from './lint.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '../..');

/** Load the quality gate configuration with explicit error reporting. */
export function loadQualityConfig(rootDir = DEFAULT_ROOT) {
  const path = join(rootDir, 'config/quality-gate.json');
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read quality gate config "${path}": ${error.message}`, { cause: error });
  }
}
