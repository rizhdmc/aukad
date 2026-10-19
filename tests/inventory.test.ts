import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { buildManifest, runInventory, scanMarkdownFiles, writeManifest } from '../src/core/inventory/index.ts';
import type { ContentRules } from '../src/core/inventory/types.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'aukad-inventory-'));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

const rules: ContentRules = {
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

describe('inventory', () => {
  it('scans only markdown files in sorted order', () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, '2026乙：主题B-来源.md'), 'x');
    writeFileSync(join(dir, '2026甲：主题A-来源.md'), 'x');
    writeFileSync(join(dir, 'ignore.txt'), 'x');
    assert.deepEqual(scanMarkdownFiles(dir, '.md'), [
      '2026乙：主题B-来源.md',
      '2026甲：主题A-来源.md',
    ]);
  });

  it('builds manifest with stats and errors', () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, '2026专栏：主题-来源.md'), 'x');
    writeFileSync(join(dir, '2025快讯：另一主题-其他来源.md'), 'x');
    writeFileSync(join(dir, 'README.md'), '# docs');

    const manifest = buildManifest(rules, { rootDir: dir, generatedAt: '2026-10-21T00:00:00.000Z' });
    assert.equal(manifest.generatedAt, '2026-10-21T00:00:00.000Z');
    assert.equal(manifest.stats.totalFiles, 3);
    assert.equal(manifest.stats.parsed, 2);
    assert.equal(manifest.stats.skipped, 1);
    assert.deepEqual(manifest.stats.byYear, { '2025': 1, '2026': 1 });
    assert.deepEqual(manifest.errors[0], {
      file: 'README.md',
      code: 'malformed_filename',
      message: manifest.errors[0].message,
    });
  });

  it('writes manifest to configured path and loads config from disk', () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, '2026专栏：主题-来源.md'), 'x');
    const configPath = join(dir, 'rules.json');
    const outputPath = join(dir, 'out', 'content-manifest.json');
    writeFileSync(configPath, JSON.stringify({ ...rules, rootDir: dir, outputPath }), 'utf8');

    const manifest = runInventory({ configPath, rootDir: dir });
    assert.equal(manifest.stats.parsed, 1);
    const written = JSON.parse(readFileSync(outputPath, 'utf8'));
    assert.equal(written.items[0].topic, '主题');
  });

  it('surfaces config read errors', () => {
    assert.throws(() => runInventory({ configPath: join(makeTempDir(), 'missing.json') }), /Unable to read config/);
  });

  it('supports writing manifest with absolute path', () => {
    const dir = makeTempDir();
    const target = join(dir, 'manifest.json');
    writeManifest({ ...buildManifest(rules, { rootDir: dir }), version: 1 }, target);
    assert.equal(JSON.parse(readFileSync(target, 'utf8')).version, 1);
  });
});
