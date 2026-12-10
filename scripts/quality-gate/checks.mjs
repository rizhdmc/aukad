import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';

/** Check syntax of every TypeScript source via native Node stripping. */
export function checkSyntax(rootDir) {
  const files = walk(rootDir, 'src', /\.ts$/);
  const failures = [];
  for (const file of files) {
    try {
      execFileSync(process.execPath, ['--check', file], { cwd: rootDir, encoding: 'utf8', stdio: 'pipe' });
    } catch (error) {
      failures.push({ file: relative(rootDir, file), message: String(error.stderr ?? error.message).trim() });
    }
  }
  return { ok: failures.length === 0, filesChecked: files.length, failures };
}

/** Validate all JSON configuration files in config/. */
export function checkConfigs(rootDir) {
  const files = walk(rootDir, 'config', /\.json$/);
  const failures = [];
  for (const file of files) {
    try {
      JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      failures.push({ file: relative(rootDir, file), message: (error).message });
    }
  }
  return { ok: failures.length === 0, filesChecked: files.length, failures };
}
