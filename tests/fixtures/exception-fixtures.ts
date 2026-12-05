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

export function loadProjectSchema(): ContentSchema {
  return loadSchema(DEFAULT_SCHEMA_PATH);
}

export function minimalFrontmatter(overrides: Record<string, string> = {}): string {
  const fields: Record<string, string> = {
    title: '测试文档',
    year: '2026',
    section: '百科全解',
    source: '测试来源',
    slug: '2026-百科全解-测试文档-01234567',
    canonical_path: 'content/2026/2026-百科全解-测试文档-01234567.md',
    status: 'published',
    ...overrides,
  };
  const lines = ['---'];
  for (const [key, value] of Object.entries(fields)) lines.push(`${key}: ${JSON.stringify(value)}`);
  lines.push('---', '', '正文内容。', '');
  return lines.join('\n');
}

export const VALID_POLICY: LinkPolicy = { ...DEFAULT_LINK_POLICY };

/** Malformed filename variants for inventory / parser regression tests. */
export const MALFORMED_FILENAMES = [
  'README.md',
  '2026百科全解：主题-来源.txt',
  '2026百科全解：-来源.md',
  '2026百科全解：主题-.md',
  '2026：主题-来源.md',
  '2026百科全解：主题来源.md',
  '   .md',
] as const;

/** Invalid UTF-8 byte sequence (0xFF 0xFE) embedded in an otherwise valid document. */
export function invalidUtf8Document(): Buffer {
  return Buffer.concat([
    Buffer.from(minimalFrontmatter(), 'utf8'),
    Buffer.from([0xff, 0xfe, 0x80]),
    Buffer.from('\n', 'utf8'),
  ]);
}

/** UTF-8 BOM prefixed document fixture. */
export function bomDocument(): Buffer {
  return Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(minimalFrontmatter(), 'utf8')]);
}

/** Duplicate slug/canonical_path pairs used by boundary validation tests. */
