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
