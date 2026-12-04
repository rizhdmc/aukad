import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSchema, DEFAULT_SCHEMA_PATH } from '../../src/core/frontmatter/index.ts';
import type { ContentSchema } from '../../src/core/frontmatter/types.ts';
import type { ContentRules } from '../../src/core/inventory/types.ts';
import type { LinkPolicy } from '../../src/core/link-checker/types.ts';
import { DEFAULT_LINK_POLICY } from '../../src/core/link-checker/policy.ts';

const trackedDirs: string[] = [];

/** Create an isolated temporary directory that is cleaned up when tests finish. */
export function createFixtureDir(prefix = 'aukad-fixture-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  trackedDirs.push(dir);
  return dir;
}

export function cleanupFixtures(): void {
  while (trackedDirs.length > 0) {
    const dir = trackedDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
}

export function writeFixture(dir: string, relativePath: string, content: string | Buffer): string {
  const target = join(dir, relativePath.replace(/[\\/]/g, '/'));
  const normalized = relativePath.replace(/\\/g, '/');
  const slash = normalized.lastIndexOf('/');
  if (slash > 0) {
    mkdirSync(join(dir, normalized.slice(0, slash)), { recursive: true });
  }
  writeFileSync(target, content);
  return target;
}

export const DEFAULT_RULES: ContentRules = {
  version: 1,
  rootDir: '.',
  outputPath: 'content-manifest.json',
  fileExtension: '.md',
  filename: {
    columnSeparator: '：',
    sourceSeparator: '-',
    yearDigits: 4,
    minYear: 2000,
    maxYear: 2100,
  },
  strict: false,
};
