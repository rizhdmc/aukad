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
