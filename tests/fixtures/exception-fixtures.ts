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

