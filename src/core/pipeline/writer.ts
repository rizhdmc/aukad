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
export function writeIndex(index: PipelineIndex, options: WriteOptions): string {
  const target = assertSafeOutputPath(options.outputPath);
  const payload = serializeIndex(index);
  try {
    mkdirSync(dirname(target), { recursive: true });
    if (!options.atomicWrite) {
      writeFileSync(target, payload, 'utf8');
    } else {
      const temp = `${target}.${process.pid}.tmp`;
      try {
        writeFileSync(temp, payload, 'utf8');
        renameSync(temp, target);
      } catch (error) {
        rmSync(temp, { force: true });
        throw error;
      }
    }
  } catch (error) {
    const message = `Unable to write index "${options.outputPath}": ${(error as Error).message}`;
    options.logger.error('write_error', message, { stage: 'write', file: options.outputPath, code: 'write_failed' });
    throw new WriteError(message, { file: options.outputPath, cause: error });
  }
  options.logger.info('write_complete', `Wrote index to ${resolve(options.outputPath)}`, {
    stage: 'write',
    details: { atomic: options.atomicWrite, bytes: Buffer.byteLength(payload, 'utf8') },
  });
  return target;
}
