import { createHash } from 'node:crypto';

/** Deterministic short hash of the legacy filename, used to keep slugs unique. */
export function shortHash(input: string, length = 8): string {
  if (!Number.isInteger(length) || length < 1 || length > 64) {
    throw new RangeError('Hash length must be an integer between 1 and 64');
  }
  return createHash('sha256').update(input, 'utf8').digest('hex').slice(0, length);
}

/** Normalize arbitrary text into a predictable, filesystem-safe Unicode slug. */
export function slugify(text: string, maxLength = 40): string {
  const normalized = text.normalize('NFKC').toLowerCase();
  const cleaned = normalized
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return 'untitled';
  const chars = Array.from(cleaned);
  if (chars.length <= maxLength) return cleaned;
  return chars.slice(0, maxLength).join('').replace(/-+$/g, '') || 'untitled';
}

