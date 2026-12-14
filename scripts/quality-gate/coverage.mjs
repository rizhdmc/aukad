import { spawnSync } from 'node:child_process';

const cleanLine = (line) => line.replace(/^\s*[ℹi]\s*/, '').trimEnd();

/** Parse Node.js --experimental-test-coverage text output into percentage metrics. */
export function parseCoverageTable(text) {
  const lines = text.split(/\r?\n/).map(cleanLine);
  const start = lines.findIndex((line) => /^file\s*\|/i.test(line.trim()));
  if (start === -1) return null;

  const header = lines[start].split('|').map((cell) => cell.trim().toLowerCase());
  const findColumn = (...names) => header.findIndex((cell) => names.includes(cell));
  const columns = {
    lines: findColumn('line %', 'lines'),
    branches: findColumn('branch %', 'branches'),
    functions: findColumn('funcs %', 'functions', 'func %'),
    statements: findColumn('stmt %', 'statements'),
  };

  const rows = [];
  for (let i = start + 2; i < lines.length; i++) {
    if (!lines[i].includes('|')) break;
    rows.push(lines[i]);
  }
  const allRow = rows.find((line) => line.split('|')[0].trim().toLowerCase() === 'all files') ?? rows[rows.length - 1];
  if (!allRow) return null;

  const cells = allRow.split('|').map((cell) => cell.trim());
  const percentOf = (cell) => {
    const match = cell.match(/([0-9]+(?:\.[0-9]+)?)\s*%/);
    return match ? Number(match[1]) : null;
  };
  const metrics = {};
  for (const [name, index] of Object.entries(columns)) {
    if (index >= 0) metrics[name] = percentOf(cells[index] ?? '');
  }
  return Object.keys(metrics).length > 0 ? metrics : null;
}

/** Evaluate coverage thresholds against measured percentage metrics. */
export function checkThresholds(metrics, thresholds) {
  const failures = [];
  for (const [metric, minimum] of Object.entries(thresholds)) {
    const actual = metrics?.[metric];
    if (typeof actual !== 'number' || Number.isNaN(actual)) {
      failures.push({ metric, minimum, actual: null, message: `Unable to measure ${metric} coverage` });
    } else if (actual < minimum) {
      failures.push({ metric, minimum, actual, message: `${metric} coverage ${actual}% is below threshold ${minimum}%` });
    }
  }
  return { ok: failures.length === 0, failures };
}

/** Run the unit test suite with Node's built-in coverage instrumentation. */
export function measureCoverage(rootDir, thresholds, testArgs = ['tests/*.test.ts']) {
  const result = spawnSync('node', ['--test', '--experimental-test-coverage', ...testArgs], {
    cwd: rootDir,
    encoding: 'utf8',
    timeout: 120000,
  });
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  const metrics = parseCoverageTable(output);
  const thresholdResult = checkThresholds(metrics, thresholds);
  return {
    ok: result.status === 0 && thresholdResult.ok,
    testExitCode: result.status,
    metrics,
    failures: thresholdResult.failures,
    output: result.status === 0 ? '' : output.split('\n').map(cleanLine).slice(-20).join('\n'),
  };
}
