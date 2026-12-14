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
