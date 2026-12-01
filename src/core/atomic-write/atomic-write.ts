import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { WriteError } from '../errors/index.ts';
import type { AtomicWriteOptions, AtomicWriteResult } from './types.ts';

interface Backup {
  path: string;
  data: Buffer | null;
}

function createBackup(target: string): Backup {
  if (!existsSync(target)) return { path: target, data: null };
  try {
    return { path: target, data: readFileSync(target) };
  } catch (error) {
    throw new WriteError(`Unable to read existing target for rollback: ${(error as Error).message}`, {
      file: target,
      cause: error,
    });
  }
}

function restoreBackup(backup: Backup): void {
  if (backup.data !== null) {
    writeFileSync(backup.path, backup.data);
  } else {
    rmSync(backup.path, { force: true });
  }
}
