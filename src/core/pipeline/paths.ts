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

/** Resolve a candidate file/directory inside root, rejecting any escape via segments or symlinks. */
export function resolveWithinRoot(rootDir: string, candidate: string): string {
  const root = resolve(rootDir);
  assertSafeRelativePath(candidate);
  const target = resolve(root, candidate);
  const rel = relative(root, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel) || rel.startsWith(sep)) {
    throw new PathTraversalError('Resolved path escapes root directory', {
      file: candidate,
      details: { rootDir: root, candidate },
    });
  }
  try {
    const realRoot = realpathSync(root);
    const realTarget = realpathSync(target);
    const realRel = relative(realRoot, realTarget);
    if (realRel === '' || realRel.startsWith('..') || isAbsolute(realRel) || realRel.startsWith(sep)) {
      throw new PathTraversalError('Symlink target escapes root directory', {
        file: candidate,
        details: { rootDir: realRoot, target: realTarget },
      });
    }
  } catch (error) {
    if (error instanceof PathTraversalError) throw error;
    // Missing symlink target is handled by the caller's read operation.
  }
  return target;
}

/** Validate a repository-relative output path without allowing traversal above cwd. */
export function assertSafeOutputPath(outputPath: string): string {
  if (typeof outputPath !== 'string' || outputPath.includes('\0')) {
    throw new PathTraversalError('Output path is invalid', { details: { outputPath } });
  }
  const normalized = outputPath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  if (segments.some((segment) => segment === '..')) {
    throw new PathTraversalError('Output path traversal ("..") is not allowed', { details: { outputPath } });
  }
  return resolve(outputPath);
}
