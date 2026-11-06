import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { EXIT_CODES, InputError, PathTraversalError, PipelineError, formatPipelineError } from '../errors/index.ts';
import type { Logger } from '../logging/index.ts';
import { assertSafeRelativePath, resolveWithinRoot } from './paths.ts';

export interface LoadedDocument {
  /** Repository-relative safe file name (never contains traversal segments). */
  file: string;
  /** Absolute path on disk. */
  absolutePath: string;
  buffer: Buffer;
}

export interface LoaderOptions {
  rootDir: string;
  extension: string;
  logger: Logger;
}

function isSafeFilename(name: string): boolean {
  if (name === '.' || name === '..' || name.includes('\0') || name.includes('/') || name.includes('\\')) {
    return false;
  }
  return true;
}

/** Scan the root directory and read Markdown documents with strict path validation. */
export function loadDocuments(options: LoaderOptions): LoadedDocument[] {
  const root = resolve(options.rootDir);
  const ext = options.extension.toLowerCase();
  let entries;
  try {
    entries = readdirSync(root, { withFileTypes: true });
  } catch (error) {
    throw new PipelineError('root_unreadable', `Unable to read root directory "${root}": ${(error as Error).message}`, {
      stage: 'load',
      exitCode: EXIT_CODES.IO,
      cause: error,
    });
  }

  const documents: LoadedDocument[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(ext)) continue;
    const file = entry.name;
    try {
      assertSafeRelativePath(file, { file });
      if (!isSafeFilename(file)) {
        throw new PathTraversalError('Unsafe filename', { file, details: { name: file } });
      }
      const absolutePath = resolveWithinRoot(root, file);
      const stat = statSync(absolutePath);
      if (stat.isSymbolicLink()) {
        throw new PathTraversalError('Symlinked input files are not allowed', { file });
      }
      documents.push({ file, absolutePath, buffer: readFileSync(absolutePath) });
    } catch (error) {
      options.logger.warn('load_error', formatPipelineError(error), {
        stage: 'load',
        file,
        code: error instanceof PipelineError ? error.code : 'root_unreadable',
      });
      throw error;
    }
  }

  documents.sort((a, b) => a.file.localeCompare(b.file, 'zh-Hans-CN'));
  options.logger.info('load_complete', `Loaded ${documents.length} document(s)`, {
    stage: 'load',
    details: { rootDir: root, count: documents.length },
  });
  return documents;
}

/** Load a single document by filename from a verified root. */
export function loadDocument(rootDir: string, file: string): LoadedDocument {
  assertSafeRelativePath(file, { file });
  if (!isSafeFilename(file)) {
    throw new InputError('malformed_filename', 'Unsafe filename', { file, stage: 'load' });
  }
  const absolutePath = resolveWithinRoot(rootDir, file);
  return { file, absolutePath, buffer: readFileSync(absolutePath) };
}

export function joinRoot(rootDir: string, file: string): string {
  return join(resolve(rootDir), file);
}
