import { resolve } from 'node:path';
import type { SchemaProperty } from '../frontmatter/types.ts';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const SAFE_CANONICAL_PATH = /^content\/(?:undated|\d{4})\/[\p{L}\p{N}._-]+\.md$/u;
const CANONICAL_SLUG = /^\d{4}-[\p{L}\p{N}-]+-[0-9a-f]{8}$/u;

export function isSafeCanonicalPath(value: string): boolean {
  if (!SAFE_CANONICAL_PATH.test(value)) return false;
  const normalized = value.replace(/\\/g, '/');
  if (normalized !== value || normalized.includes('..') || normalized.includes('//')) return false;
  const resolved = resolve(normalized);
  if (!resolved.replace(/\\/g, '/').includes('/content/')) return false;
  return true;
}

export function isValidSlug(value: string): boolean {
  return CANONICAL_SLUG.test(value) && !value.includes('--');
}

/** Strict calendar date validation (rejects 2026-02-30, 2026-13-01, etc.). */
