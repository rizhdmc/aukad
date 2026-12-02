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
