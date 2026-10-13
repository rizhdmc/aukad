import type {
  ContentRules,
  FilenameRules,
  InventoryError,
  InventoryItem,
  InventoryWarning,
} from './types.ts';

export type ParseResult =
  | { ok: true; item: InventoryItem }
  | { ok: false; error: InventoryError };

const REGEXP_SPECIALS = new Set(['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\']);

function escapeRegExp(value: string): string {
  return Array.from(value, (ch) => (REGEXP_SPECIALS.has(ch) ? '\\' + ch : ch)).join('');
}

function buildPattern(rules: FilenameRules): RegExp {
  const col = escapeRegExp(rules.columnSeparator);
  const src = escapeRegExp(rules.sourceSeparator);
  const digits = Math.max(1, Math.floor(rules.yearDigits));
  const yearGroup = '(?<year>\\d{' + digits + '})?';
  const columnGroup = '(?<column>[^' + col + ']*)';
  const topicGroup = '(?<topic>.*)';
  const sourceGroup = '(?<source>[^' + src + ']*)';
  return new RegExp('^' + yearGroup + columnGroup + col + topicGroup + src + sourceGroup + '$', 'u');
}

export function validateRules(rules: ContentRules): void {
  if (!rules || typeof rules !== 'object') {
    throw new TypeError('Content rules must be an object');
  }
  const f = rules.filename;
  if (!f || typeof f !== 'object') {
    throw new TypeError('Content rules must define "filename"');
  }
  if (!f.columnSeparator || !f.sourceSeparator) {
    throw new TypeError('Filename separators must be non-empty strings');
  }
  if (f.columnSeparator === f.sourceSeparator) {
    throw new TypeError('Column and source separators must differ');
  }
  if (!Number.isInteger(f.yearDigits) || f.yearDigits < 1) {
    throw new TypeError('filename.yearDigits must be a positive integer');
  }
  if (!Number.isInteger(f.minYear) || !Number.isInteger(f.maxYear) || f.minYear > f.maxYear) {
    throw new TypeError('filename.minYear/maxYear must be valid ordered integers');
  }
  if (typeof rules.fileExtension !== 'string' || !rules.fileExtension.startsWith('.')) {
    throw new TypeError('fileExtension must start with "."');
  }
}

