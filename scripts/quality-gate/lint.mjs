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

