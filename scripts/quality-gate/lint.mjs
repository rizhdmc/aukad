import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/** Expand a `**` glob rooted at `base` into a sorted list of existing files. */
function expandGlob(base, pattern) {
  const normalized = pattern.replace(/\\/g, '/');
  if (normalized.includes('**')) {
    const prefix = normalized.slice(0, normalized.indexOf('**')).replace(/\/$/, '');
    const suffix = normalized.slice(normalized.indexOf('**') + 2).replace(/^\//, '');
    const startDir = prefix ? join(base, prefix) : base;
    const results = [];
    const walk = (dir) => {
      let entries;
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile() && matchSimple(suffix, relative(startDir, full).replace(/\\/g, '/'))) {
          results.push(full);
        }
      }
    };
    walk(startDir);
    return results;
  }
  const target = join(base, normalized);
  try {
    return statSync(target).isFile() ? [target] : [];
  } catch {
    return [];
  }
}

function matchSimple(pattern, value) {
  if (!pattern) return true;
  const regex = new RegExp('^' + pattern.split(/(\*)/).map((part) => (part === '*' ? '.*' : part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$');
  return regex.test(value);
}

function isExcluded(rel, excludes) {
  return excludes.some((pattern) => matchSimple(pattern, rel) || rel.startsWith(pattern.replace(/\/$/, '') + '/'));
}

/** Collect TypeScript sources covered by the lint configuration. */
export function collectSources(rootDir, config) {
  const files = [];
  const seen = new Set();
  for (const pattern of config.include ?? []) {
    for (const file of expandGlob(rootDir, pattern)) {
      const rel = relative(rootDir, file).replace(/\\/g, '/');
      if (isExcluded(rel, config.exclude ?? []) || seen.has(rel)) continue;
      seen.add(rel);
      files.push({ rel, file });
    }
  }
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

function checkText(rel, text, config) {
  const issues = [];
  const rules = config.rules ?? {};
  const fmt = config.format ?? {};
  const lines = text.split('\n');
  const hasFinalNewline = text.endsWith('\n');
  const effectiveLines = hasFinalNewline ? lines.slice(0, -1) : lines;

  if (rules.noCrlf !== 'off' && text.includes('\r')) {
    issues.push({ file: rel, line: 0, rule: 'noCrlf', severity: 'error', message: 'CRLF line endings detected (expected LF)' });
  }
  if (rules.noTabs !== 'off') {
    effectiveLines.forEach((line, idx) => {
      if (line.includes('\t')) {
        issues.push({ file: rel, line: idx + 1, rule: 'noTabs', severity: 'error', message: 'Tab character detected' });
      }
    });
  }
  if (rules.noTrailingWhitespace !== 'off') {
    effectiveLines.forEach((line, idx) => {
      if (/[ \t]+$/.test(line)) {
        issues.push({ file: rel, line: idx + 1, rule: 'noTrailingWhitespace', severity: 'error', message: 'Trailing whitespace' });
      }
    });
  }
  if (rules.requireFinalNewline !== 'off' && !hasFinalNewline) {
    issues.push({ file: rel, line: effectiveLines.length, rule: 'requireFinalNewline', severity: 'error', message: 'Missing final newline' });
  }
  if (rules.maxLineLength !== 'off' && typeof fmt.maxLineLength === 'number') {
    effectiveLines.forEach((line, idx) => {
      if (line.length > fmt.maxLineLength) {
        issues.push({
          file: rel,
          line: idx + 1,
          rule: 'maxLineLength',
          severity: 'warn',
          message: `Line length ${line.length} exceeds ${fmt.maxLineLength}`,
        });
      }
    });
  }
  if (rules.noConsoleLog !== 'off') {
    effectiveLines.forEach((line, idx) => {
      if (/\bconsole\.log\s*\(/.test(line)) {
        issues.push({ file: rel, line: idx + 1, rule: 'noConsoleLog', severity: 'error', message: 'Use process.stdout.write instead of console.log' });
      }
    });
  }
  if (rules.noDebugger !== 'off') {
    effectiveLines.forEach((line, idx) => {
      if (/^\s*debugger\b/.test(line)) {
        issues.push({ file: rel, line: idx + 1, rule: 'noDebugger', severity: 'error', message: 'debugger statement is not allowed' });
      }
    });
  }
  if (rules.requireExplicitImportExtension !== 'off') {
    effectiveLines.forEach((line, idx) => {
      if (/^\s*import\s+.*from\s+['"]\.\.?\/[^'"]+['"]/.test(line) && !/['"]\.\.?\/[^'"]+\.(?:ts|mjs|js|json)['"]/.test(line)) {
        issues.push({ file: rel, line: idx + 1, rule: 'requireExplicitImportExtension', severity: 'error', message: 'Relative import must include an explicit file extension' });
      }
    });
  }
  if (rules.noUnusedImports !== 'off') {
    const importRe = /^import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"][^'"]+['"];?/gm;
    const body = text.replace(importRe, '');
    for (const match of text.matchAll(importRe)) {
      const clause = match[1];
      const named = clause.match(/\{([^}]*)\}/);
      const names = [];
      if (named) {
        for (const part of named[1].split(',')) {
          const trimmed = part.trim().replace(/^type\s+/, '');
          const alias = trimmed.split(/\s+as\s+/).pop().trim();
          if (alias) names.push(alias);
        }
      }
      const defaultMatch = clause.replace(/\{[^}]*\}/, '').replace(/,\s*/g, '').trim();
      if (defaultMatch && /^[A-Za-z_$][\w$]*$/.test(defaultMatch)) names.push(defaultMatch);
      for (const name of names) {
        if (!new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(body)) {
          const lineNo = text.slice(0, match.index).split('\n').length;
          issues.push({ file: rel, line: lineNo, rule: 'noUnusedImports', severity: 'error', message: `Unused import "${name}"` });
        }
      }
    }
  }
  return issues;
}

/** Run configured lint rules against all matched sources. */
export function runLint(rootDir, config, maxIssues = 0) {
  const sources = collectSources(rootDir, config);
  const issues = [];
  for (const { rel, file } of sources) {
    issues.push(...checkText(rel, readFileSync(file, 'utf8'), config));
  }
  const errors = issues.filter((issue) => issue.severity === 'error');
  const warnings = issues.filter((issue) => issue.severity === 'warn');
  return {
    ok: errors.length === 0 && issues.length <= maxIssues,
    filesChecked: sources.length,
    errorCount: errors.length,
    warningCount: warnings.length,
    issues,
  };
}
