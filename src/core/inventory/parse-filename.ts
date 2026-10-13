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
