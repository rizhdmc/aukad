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
