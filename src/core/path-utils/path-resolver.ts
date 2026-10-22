import { readFileSync } from 'node:fs';
import { shortHash } from './slug.ts';
import type { MigrationEntry, MigrationMap, PathError, PathResolution } from './types.ts';

export const DEFAULT_MIGRATION_MAP_PATH = 'config/migration-map.json';
export const DEFAULT_CONTENT_DIR = 'content';

/** Normalize a repository-relative POSIX-style path and reject traversal / absolute paths. */
export function normalizeRelativePath(input: string): string | null {
  if (typeof input !== 'string' || input.trim() === '' || input.includes('\0')) return null;
  const unified = input.trim().replace(/\\/g, '/');
  if (unified.startsWith('/') || /^[A-Za-z]:/.test(unified)) return null;
  const segments: string[] = [];
  for (const segment of unified.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') return null;
    segments.push(segment);
  }
  return segments.length > 0 ? segments.join('/') : null;
}

export function assertSafeRelativePath(input: string): string {
  const normalized = normalizeRelativePath(input);
  if (normalized === null) {
    throw new Error(`Unsafe or invalid relative path: "${input}"`);
  }
  return normalized;
}

function fail(input: string, code: PathError['code'], message: string): PathResolution {
  return { ok: false, input, error: { code, message, input } };
}

function isValidEntry(entry: unknown): entry is MigrationEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Record<string, unknown>;
  return (
    typeof e.legacyPath === 'string' && typeof e.newPath === 'string' &&
    typeof e.originalTitle === 'string' && e.originalTitle.length > 0 &&
    typeof e.slug === 'string' && e.slug.length > 0 &&
    Number.isInteger(e.year) &&
    typeof e.column === 'string' && typeof e.topic === 'string' && typeof e.source === 'string'
  );
}
