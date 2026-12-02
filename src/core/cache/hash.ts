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
