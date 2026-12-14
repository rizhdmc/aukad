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

/** Execute all enabled quality checks and return a structured report. */
export function runQualityGate(rootDir = DEFAULT_ROOT, config = loadQualityConfig(rootDir)) {
  const checks = config.checks ?? {};
  const report = { ok: true, rootDir, version: config.version, checks: {} };
  const record = (name, result) => {
    report.checks[name] = result;
    if (!result.ok) report.ok = false;
  };

  if (checks.syntax !== false) record('syntax', checkSyntax(rootDir));
  if (checks.configs !== false) record('configs', checkConfigs(rootDir));
  if (checks.lint !== false) {
    const lintConfig = JSON.parse(readFileSync(join(rootDir, config.lint?.config ?? 'config/lint.json'), 'utf8'));
    record('lint', runLint(rootDir, lintConfig, config.lint?.maxIssues ?? 0));
  }
  if (checks.tests !== false || checks.coverage !== false) {
    const coverage = measureCoverage(rootDir, checks.coverage === false ? {} : config.coverage ?? {});
    const testsOk = coverage.testExitCode === 0;
    record('tests', { ok: testsOk, exitCode: coverage.testExitCode, output: coverage.output });
    if (checks.coverage !== false) {
      record('coverage', {
        ok: coverage.ok,
        metrics: coverage.metrics,
        failures: coverage.failures,
        thresholds: config.coverage ?? {},
      });
    }
  }
  if (checks.docs !== false) record('docs', checkDocs(rootDir, config.documentation ?? {}));
  if (checks.rootCleanup !== false) record('rootCleanup', checkRootCleanup(rootDir, config.rootCleanup ?? {}));

  return report;
}
