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

export interface SlugParts {
  year: number;
  column: string;
  topic: string;
  source: string;
}

/** Build a canonical slug: <year>-<column>-<topic>-<hash8-of-legacy-filename>. */
export function buildContentSlug(parts: SlugParts, legacyPath: string, options: { maxColumn?: number; maxTopic?: number; hashLength?: number } = {}): string {
  if (!Number.isInteger(parts.year) || parts.year < 0) {
    throw new RangeError('Slug year must be a non-negative integer');
  }
  const column = slugify(parts.column, options.maxColumn ?? 20);
  const topic = slugify(parts.topic, options.maxTopic ?? 40);
  const hash = shortHash(legacyPath, options.hashLength ?? 8);
  return `${parts.year}-${column}-${topic}-${hash}`;
}

/** Parse a canonical slug back into its year / hash components. */
export function parseContentSlug(slug: string): { year: number; hash: string } | null {
  const match = /^(\d{4})-(?:\p{L}|\p{N}|-)+-([0-9a-f]{8})$/u.exec(slug);
  if (!match) return null;
  return { year: Number(match[1]), hash: match[2] };
}
