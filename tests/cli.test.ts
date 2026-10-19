import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { main, parseCliArgs } from '../src/cli/inventory-cli.ts';

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'aukad-cli-'));
  tempDirs.push(dir);
  return dir;
}
after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe('inventory CLI', () => {
  it('parses flags', () => {
    assert.deepEqual(parseCliArgs(['--root', 'docs', '--strict', '--dry-run']), {
      root: 'docs',
      config: 'config/content-rules.json',
      output: undefined,
      strict: true,
      dryRun: true,
      help: false,
    });
  });

  it('returns 0 for --help', () => {
    assert.equal(main(['--help']), 0);
  });

  it('returns 2 for unknown options', () => {
    assert.equal(main(['--unknown']), 2);
  });

  it('generates manifest in --dry-run with --strict success', () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, '2026专栏：主题-来源.md'), 'x');
    const configPath = join(dir, 'config.json');
    writeFileSync(configPath, JSON.stringify({
      version: 1,
      rootDir: dir,
      outputPath: join(dir, 'manifest.json'),
      fileExtension: '.md',
      filename: { columnSeparator: '：', sourceSeparator: '-', yearDigits: 4, minYear: 2000, maxYear: 2100 },
      strict: false,
    }), 'utf8');
    assert.equal(main(['--config', configPath, '--dry-run', '--strict']), 0);
  });
});
