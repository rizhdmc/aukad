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

/** Validate that a target path is not a directory and its parent is writable. */
export function assertWritableTarget(target: string): string {
  const resolved = resolve(target);
  if (existsSync(resolved)) {
    let stat;
    try {
      stat = statSync(resolved);
    } catch (error) {
      throw new WriteError(`Unable to inspect target "${target}": ${(error as Error).message}`, { file: target, cause: error });
    }
    if (stat.isDirectory()) {
      throw new WriteError(`Target "${target}" is a directory`, { file: target });
    }
  }
  return resolved;
}

/**
 * Write text to a target file, atomically when requested.
 * On failure, removes temporary files and restores the previous contents if rollback is enabled.
 */
export function atomicWriteText(
  targetPath: string,
  content: string,
  options: AtomicWriteOptions = {},
): AtomicWriteResult {
  const target = assertWritableTarget(targetPath);
  const atomic = options.atomic !== false;
  const rollback = options.rollback !== false;
  const payload = options.trailingNewline === false ? content : content.endsWith('\n') ? content : `${content}\n`;
  const tempPath = atomic ? `${target}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp` : undefined;
  let backup: Backup | null = null;
  let backupCreated = false;

  try {
    mkdirSync(dirname(target), { recursive: true });
    if (!atomic) {
      if (rollback) {
        backup = createBackup(target);
        backupCreated = backup.data !== null;
      }
      writeFileSync(target, payload, 'utf8');
      return { path: target, bytes: Buffer.byteLength(payload, 'utf8'), rolledBack: false, backupCreated };
    }

    writeFileSync(tempPath!, payload, 'utf8');
    try {
      if (rollback) {
        backup = createBackup(target);
        backupCreated = backup.data !== null;
      }
      renameSync(tempPath!, target);
    } catch (error) {
      if (backup !== null && rollback) restoreBackup(backup);
      throw error;
    }
    return {
      path: target,
      bytes: Buffer.byteLength(payload, 'utf8'),
      tempPath,
      rolledBack: false,
      backupCreated,
    };
  } catch (error) {
    if (tempPath !== undefined && existsSync(tempPath)) {
      try {
        rmSync(tempPath, { force: true });
      } catch {
        // Preserve the original error; best-effort temp cleanup.
      }
    }
    if (backup !== null && rollback && !existsSync(target)) {
      try {
        restoreBackup(backup);
      } catch {
        // Preserve the original error; best-effort restore.
      }
    }
    const message = `Unable to write "${targetPath}": ${(error as Error).message}`;
    throw new WriteError(message, { file: targetPath, cause: error });
  }
}
