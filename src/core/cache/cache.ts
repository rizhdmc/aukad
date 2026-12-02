import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { WriteError } from '../errors/index.ts';
import { hashString, isSha256Hex } from './hash.ts';
import type {
  BuildCache,
  CacheEntry,
  CacheInvalidationReason,
  CacheStats,
  CacheValidation,
  IncrementalPlan,
} from './types.ts';

export const DEFAULT_CACHE_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isSafeCacheKey(key: string): boolean {
  return key.length > 0 && !key.startsWith('/') && !key.includes('\\') && !key.split('/').includes('..');
}

/** Validate a parsed cache object, returning null plus a reason when invalid. */
export function validateCache(
  raw: unknown,
  expectedVersion: number = DEFAULT_CACHE_VERSION,
): CacheValidation {
  if (!isRecord(raw)) {
    return { cache: null, reason: 'cache_corrupt', message: 'Cache root must be a JSON object' };
  }
  if (raw.version !== expectedVersion) {
    return {
      cache: null,
      reason: 'cache_version_mismatch',
      message: `Cache version ${String(raw.version)} does not match expected ${expectedVersion}`,
    };
  }
  if (raw.algorithm !== 'sha256') {
    return { cache: null, reason: 'cache_corrupt', message: 'Unsupported cache algorithm' };
  }
  if (!isSha256Hex(raw.inputsHash)) {
    return { cache: null, reason: 'cache_corrupt', message: 'Invalid or missing inputsHash' };
  }
  if (!isRecord(raw.entries)) {
    return { cache: null, reason: 'cache_corrupt', message: 'Cache entries must be an object' };
  }
  const entries: Record<string, CacheEntry> = {};
  for (const [key, value] of Object.entries(raw.entries)) {
    if (!isSafeCacheKey(key) || !isRecord(value)) {
      return { cache: null, reason: 'cache_corrupt', message: `Invalid cache entry "${key}"` };
    }
    if (!isSha256Hex(value.hash) || !isSha256Hex(value.outputHash)) {
      return { cache: null, reason: 'cache_corrupt', message: `Invalid digest in cache entry "${key}"` };
    }
    if (typeof value.size !== 'number' || !Number.isInteger(value.size) || value.size < 0) {
      return { cache: null, reason: 'cache_corrupt', message: `Invalid size in cache entry "${key}"` };
    }
    entries[key] = { hash: value.hash, outputHash: value.outputHash, size: value.size };
  }
  const generatedAt = typeof raw.generatedAt === 'string' && raw.generatedAt.length > 0 ? raw.generatedAt : undefined;
  return {
    cache: {
      version: expectedVersion,
      algorithm: 'sha256',
      inputsHash: raw.inputsHash,
      entries,
      ...(generatedAt === undefined ? {} : { generatedAt }),
    },
    reason: null,
  };
}

/** Load and validate a cache file; missing or unreadable files trigger invalidation. */
export function loadCache(path: string, expectedVersion: number = DEFAULT_CACHE_VERSION): CacheValidation {
  const target = resolve(path);
  if (!existsSync(target)) {
    return { cache: null, reason: 'cache_missing', message: `Cache not found: ${path}` };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(target, 'utf8'));
  } catch (error) {
    return {
      cache: null,
      reason: 'cache_unreadable',
      message: `Unable to read cache "${path}": ${(error as Error).message}`,
    };
  }
  return validateCache(raw, expectedVersion);
}

/** Serialize a cache with deterministic key and entry ordering. */
export function serializeCache(cache: BuildCache): string {
  const ordered: Record<string, CacheEntry> = {};
  for (const key of Object.keys(cache.entries).sort()) {
    const entry = cache.entries[key];
    ordered[key] = { hash: entry.hash, outputHash: entry.outputHash, size: entry.size };
  }
  return (
    JSON.stringify(
      {
        version: cache.version,
        algorithm: cache.algorithm,
        inputsHash: cache.inputsHash,
        ...(cache.generatedAt === undefined ? {} : { generatedAt: cache.generatedAt }),
        entries: ordered,
      },
      null,
      2,
    ) + '\n'
  );
}

export function saveCache(path: string, cache: BuildCache): string {
  const target = resolve(path);
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, serializeCache(cache), 'utf8');
  } catch (error) {
    throw new WriteError(`Unable to write cache "${path}": ${(error as Error).message}`, {
      file: path,
      cause: error,
    });
  }
  return target;
}

/** Build a deterministic digest for all options affecting generated output. */
export function computeInputsHash(options: Record<string, unknown>): string {
  const stable = JSON.stringify(options, Object.keys(options).sort());
  return hashString(stable);
}
