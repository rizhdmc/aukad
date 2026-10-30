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
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isValidIsoDateTime(value: string): boolean {
  const match = ISO_DATETIME.exec(value);
  if (!match) return false;
  const datePart = `${match[1]}-${match[2]}-${match[3]}`;
  if (!isValidIsoDate(datePart)) return false;
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (hour > 23 || minute > 59 || second > 59) return false;
  const tz = value.slice(19);
  if (tz.startsWith('+') || tz.startsWith('-')) {
    const tzHour = Number(tz.slice(1, 3));
    const tzMinute = Number(tz.slice(4, 6));
    if (tzHour > 23 || tzMinute > 59) return false;
  }
  return Number.isFinite(Date.parse(value));
}

export function isValidDateValue(value: string, format?: 'date' | 'date-time'): boolean {
  if (format === 'date') return isValidIsoDate(value);
  if (format === 'date-time') return isValidIsoDateTime(value);
  return isValidIsoDate(value) || isValidIsoDateTime(value);
}

export type CoerceResult =
  | { ok: true; value: string | number | boolean }
  | { ok: false; reason: 'integer' | 'number' | 'boolean' | 'string' };

/** Coerce a raw frontmatter scalar to the JSON type declared by the schema. */
export function coerceScalar(raw: string, property: SchemaProperty): CoerceResult {
  const type = property.type ?? 'string';
  if (type === 'integer') {
    if (!/^-?\d+$/.test(raw)) return { ok: false, reason: 'integer' };
    const value = Number(raw);
    return Number.isSafeInteger(value) ? { ok: true, value } : { ok: false, reason: 'integer' };
  }
  if (type === 'number') {
    if (!/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)) return { ok: false, reason: 'number' };
    const value = Number(raw);
    return Number.isFinite(value) ? { ok: true, value } : { ok: false, reason: 'number' };
  }
  if (type === 'boolean') {
    if (raw === 'true') return { ok: true, value: true };
    if (raw === 'false') return { ok: true, value: false };
    return { ok: false, reason: 'boolean' };
  }
  if (raw.startsWith('[') || raw.startsWith('{')) return { ok: false, reason: 'string' };
  return { ok: true, value: raw };
}

export function checkConstraints(value: string | number | boolean, property: SchemaProperty): string | null {
  if (property.type === 'string' && typeof value === 'string') {
    if (property.minLength !== undefined && Array.from(value).length < property.minLength) {
      return `must contain at least ${property.minLength} characters`;
    }
    if (property.maxLength !== undefined && Array.from(value).length > property.maxLength) {
      return `must contain at most ${property.maxLength} characters`;
    }
    if (property.pattern !== undefined && !new RegExp(property.pattern, 'u').test(value)) {
      return `does not match required pattern ${property.pattern}`;
    }
    if (property.enum && !property.enum.includes(value)) {
      return `must be one of: ${property.enum.join(', ')}`;
    }
  }
  if (property.type === 'integer' && typeof value === 'number') {
    if (property.minimum !== undefined && value < property.minimum) return `must be >= ${property.minimum}`;
    if (property.maximum !== undefined && value > property.maximum) return `must be <= ${property.maximum}`;
  }
  if (property.type === 'number' && typeof value === 'number') {
    if (property.minimum !== undefined && value < property.minimum) return `must be >= ${property.minimum}`;
    if (property.maximum !== undefined && value > property.maximum) return `must be <= ${property.maximum}`;
  }
  return null;
}
