import { realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { PathTraversalError } from '../errors/index.ts';

/** Reject absolute paths, Windows drive prefixes, NUL bytes and parent-directory traversal. */
export function assertSafeRelativePath(input: string, context: { file?: string } = {}): string {
  if (typeof input !== 'string' || input.trim() === '') {
    throw new PathTraversalError('Path is empty', { ...context, details: { path: input } });
  }
  if (input.includes('\0')) {
    throw new PathTraversalError('Path contains a NUL byte', { ...context, details: { path: input } });
  }
  const unified = input.replace(/\\/g, '/');
  if (unified.startsWith('/') || /^[A-Za-z]:/.test(unified)) {
    throw new PathTraversalError('Absolute paths are not allowed', { ...context, details: { path: input } });
  }
  for (const segment of unified.split('/')) {
    if (segment === '..') {
      throw new PathTraversalError('Path traversal ("..") is not allowed', { ...context, details: { path: input } });
    }
  }
  return unified;
}
