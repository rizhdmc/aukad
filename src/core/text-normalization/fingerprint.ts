import { normalizeForFingerprint, tokenize } from './normalize.ts';
import type { FingerprintOptions } from './types.ts';

/** Deterministic 64-bit FNV-1a hash rendered as 16 lowercase hex characters. */
export function stableHash(input: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of Buffer.from(input, 'utf8')) {
    hash = ((hash ^ BigInt(byte)) * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export function textFingerprint(input: string, options: FingerprintOptions = {}): string {
  return stableHash(normalizeForFingerprint(input, options));
}

export function buildShingles(tokens: string[], size = 3): Set<string> {
  const shingleSize = Math.max(1, Math.floor(size));
  if (tokens.length < shingleSize) {
    return new Set(tokens.length > 0 ? [tokens.join('\u0001')] : []);
  }
  const shingles = new Set<string>();
  for (let i = 0; i <= tokens.length - shingleSize; i++) {
    shingles.add(tokens.slice(i, i + shingleSize).join('\u0001'));
  }
  return shingles;
}

export function contentShingles(input: string, options: FingerprintOptions = {}): Set<string> {
  return buildShingles(tokenize(input, options), options.shingleSize ?? 3);
}

export interface TextSimilarity {
  shared: number;
  jaccard: number;
  containment: number;
}

/** Compare two shingle sets using Jaccard and overlap containment. */
export function compareShingles(a: ReadonlySet<string>, b: ReadonlySet<string>): TextSimilarity {
  if (a.size === 0 && b.size === 0) return { shared: 0, jaccard: 1, containment: 1 };
  if (a.size === 0 || b.size === 0) return { shared: 0, jaccard: 0, containment: 0 };
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let shared = 0;
  for (const item of small) {
    if (large.has(item)) shared++;
  }
  const union = a.size + b.size - shared;
  return {
    shared,
    jaccard: union === 0 ? 1 : shared / union,
    containment: shared / small.size,
  };
}

export function roundScore(value: number): number {
  return Math.round(value * 10000) / 10000;
}
