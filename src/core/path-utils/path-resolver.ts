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

/** Validate a parsed migration map and rebuild its lookup indexes defensively. */
export function validateMigrationMap(raw: unknown): MigrationMap {
  if (!raw || typeof raw !== 'object') {
    throw new TypeError('Migration map must be an object');
  }
  const map = raw as Record<string, unknown>;
  if (!Array.isArray(map.entries)) {
    throw new TypeError('Migration map must define an "entries" array');
  }
  const contentDir = typeof map.contentDir === 'string' ? normalizeRelativePath(map.contentDir) : DEFAULT_CONTENT_DIR;
  if (!contentDir) {
    throw new TypeError('Migration map contentDir must be a safe relative path');
  }
  const byLegacyPath: Record<string, string> = {};
  const byNewPath: Record<string, string> = {};
  for (const entry of map.entries) {
    if (!isValidEntry(entry)) {
      throw new TypeError('Migration map contains an invalid entry');
    }
    const legacyPath = normalizeRelativePath(entry.legacyPath);
    const newPath = normalizeRelativePath(entry.newPath);
    if (!legacyPath || !newPath) {
      throw new TypeError(`Migration map entry has unsafe path: "${entry.legacyPath}" -> "${entry.newPath}"`);
    }
    if (!entry.newPath.startsWith(contentDir + '/')) {
      throw new TypeError(`Migration map entry is outside the content directory: "${entry.newPath}"`);
    }
    if (Object.prototype.hasOwnProperty.call(byLegacyPath, legacyPath)) {
      throw new TypeError(`Duplicate legacyPath in migration map: "${legacyPath}"`);
    }
    if (Object.prototype.hasOwnProperty.call(byNewPath, newPath)) {
      throw new TypeError(`Duplicate newPath in migration map: "${newPath}"`);
    }
    byLegacyPath[legacyPath] = newPath;
    byNewPath[newPath] = legacyPath;
  }
  return {
    version: typeof map.version === 'number' ? map.version : 1,
    generatedAt: typeof map.generatedAt === 'string' ? map.generatedAt : '',
    rulesVersion: typeof map.rulesVersion === 'number' ? map.rulesVersion : 1,
    contentDir,
    slugStrategy: typeof map.slugStrategy === 'string' ? map.slugStrategy : '<year>-<column>-<topic>-<hash8>',
    count: map.entries.length,
    entries: map.entries,
    byLegacyPath,
    byNewPath,
  };
}

export function loadMigrationMap(mapPath: string = DEFAULT_MIGRATION_MAP_PATH): MigrationMap {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(mapPath, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read migration map "${mapPath}": ${(error as Error).message}`, { cause: error });
  }
  return validateMigrationMap(raw);
}

function indexOfEntry(map: MigrationMap, input: string): MigrationEntry | undefined {
  const normalized = normalizeRelativePath(input);
  if (!normalized) return undefined;
  const canonical = map.byLegacyPath[normalized];
  if (canonical) return map.entries.find((entry) => entry.newPath === canonical);
  if (map.byNewPath[normalized]) return map.entries.find((entry) => entry.newPath === normalized);
  return undefined;
}

/**
 * Resolve either a legacy root filename, a migrated canonical path, or a
 * convention-based content path to its canonical location and metadata.
 */
export function resolveContentPath(input: string, map: MigrationMap, extension = '.md'): PathResolution {
  if (typeof input !== 'string' || input.trim() === '') {
    return fail(input ?? '', 'invalid_path', 'Path is empty');
  }
  const normalized = normalizeRelativePath(input);
  if (normalized === null) {
    return fail(input, 'unsafe_path', 'Path must be a safe relative path without traversal');
  }
  if (!normalized.toLowerCase().endsWith(extension.toLowerCase())) {
    return fail(input, 'invalid_extension', `Expected extension ${extension}`);
  }

  const entry = indexOfEntry(map, normalized);
  if (entry) {
    const isLegacy = Object.prototype.hasOwnProperty.call(map.byLegacyPath, normalized);
    return {
      ok: true,
      input,
      legacyPath: entry.legacyPath,
      newPath: entry.newPath,
      originalTitle: entry.originalTitle,
      year: entry.year,
      kind: isLegacy ? 'legacy' : 'canonical',
    };
  }

  const yearMatch = /^(\d{4})\/([^/]+)$/.exec(normalized.slice(map.contentDir.length + 1));
  if (normalized.startsWith(map.contentDir + '/') && yearMatch) {
    const year = Number(yearMatch[1]);
    const base = yearMatch[2].slice(0, -extension.length);
    if (base.startsWith(yearMatch[1] + '-') && /-[0-9a-f]{8}$/.test(base)) {
      return {
        ok: true,
        input,
        newPath: normalized,
        year,
        kind: 'convention',
      };
    }
  }

  return fail(input, 'not_found', 'No migration entry or canonical convention matches this path');
}

export function resolveLegacyPath(legacyPath: string, map: MigrationMap): PathResolution {
  const normalized = normalizeRelativePath(legacyPath);
  if (normalized && Object.prototype.hasOwnProperty.call(map.byLegacyPath, normalized)) {
    return resolveContentPath(normalized, map);
  }
  return fail(legacyPath, 'not_found', 'Legacy path is not present in the migration map');
}

export function resolveCanonicalPath(newPath: string, map: MigrationMap): PathResolution {
  const normalized = normalizeRelativePath(newPath);
  if (normalized && Object.prototype.hasOwnProperty.call(map.byNewPath, normalized)) {
    return resolveContentPath(normalized, map);
  }
  return fail(newPath, 'not_found', 'Canonical path is not present in the migration map');
}

export function getNewPath(legacyPath: string, map: MigrationMap): string | null {
  const normalized = normalizeRelativePath(legacyPath);
  return normalized ? (map.byLegacyPath[normalized] ?? null) : null;
}

export function getLegacyPath(newPath: string, map: MigrationMap): string | null {
  const normalized = normalizeRelativePath(newPath);
  return normalized ? (map.byNewPath[normalized] ?? null) : null;
}

export function listYears(map: MigrationMap): number[] {
  return Array.from(new Set(map.entries.map((entry) => entry.year))).sort((a, b) => a - b);
}

export function listByYear(map: MigrationMap, year: number): MigrationEntry[] {
  return map.entries.filter((entry) => entry.year === year);
}

/** Verify that a canonical filename's embedded hash matches its legacy path. */
export function verifiesSlugHash(entry: MigrationEntry): boolean {
  const expected = shortHash(entry.legacyPath);
  return entry.slug.endsWith('-' + expected);
}
