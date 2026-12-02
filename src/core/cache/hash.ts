import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const HEX_64 = /^[0-9a-f]{64}$/;

/** SHA-256 hex digest of an arbitrary UTF-8 string. */
export function hashString(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** SHA-256 hex digest of raw bytes. */
export function hashBytes(input: Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

/** SHA-256 hex digest of a file's exact bytes. */
export function hashFile(path: string): { hash: string; size: number } {
  const bytes = readFileSync(path);
  return { hash: hashBytes(bytes), size: bytes.byteLength };
}

/** Combine ordered, normalized inputs into a single deterministic digest. */
export function combineHashes(parts: readonly string[]): string {
  return hashString(parts.join('\u0000'));
}

export function isSha256Hex(value: unknown): value is string {
  return typeof value === 'string' && HEX_64.test(value);
}
