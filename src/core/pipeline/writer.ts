import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { WriteError } from '../errors/index.ts';
import type { Logger } from '../logging/index.ts';
import type { PipelineIndex } from './index.ts';
import { assertSafeOutputPath } from './paths.ts';

export interface WriteOptions {
  outputPath: string;
  atomicWrite: boolean;
  logger: Logger;
}

/** Serialize a pipeline index as stable JSON with a trailing newline. */
export function serializeIndex(index: PipelineIndex): string {
  return JSON.stringify(index, null, 2) + '\n';
}

/** Write the pipeline index, optionally via a temporary file + rename to prevent half-written output. */
