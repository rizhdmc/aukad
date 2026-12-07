import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildContentSlug,
  parseContentSlug,
  shortHash,
  slugify,
} from '../../src/core/path-utils/slug.ts';
import {
  assertSafeRelativePath,
  getLegacyPath,
  getNewPath,
  listByYear,
  listYears,
  loadMigrationMap,
  normalizeRelativePath,
  resolveCanonicalPath,
  resolveContentPath,
  resolveLegacyPath,
  validateMigrationMap,
  verifiesSlugHash,
} from '../../src/core/path-utils/path-resolver.ts';
import {
  assertSafeOutputPath,
  assertSafeRelativePath as assertPipelineRelativePath,
  resolveWithinRoot,
} from '../../src/core/pipeline/paths.ts';
import { PATH_TRAVERSAL_CASES } from '../fixtures/exception-fixtures.ts';

const legacy = '2026财经分析：安盈彩票官方免费版-央视晚报.md';
const slug = `2026-财经分析-安盈彩票官方免费版-${shortHash(legacy)}`;
const sampleMap = {
  version: 1,
  generatedAt: '2026-10-21T00:00:00.000Z',
  rulesVersion: 1,
  contentDir: 'content',
  slugStrategy: '<year>-<column>-<topic>-<hash8>',
  count: 1,
  entries: [{
    legacyPath: legacy,
    newPath: `content/2026/${slug}.md`,
    originalTitle: '2026财经分析：安盈彩票官方免费版-央视晚报',
    year: 2026,
    column: '财经分析',
    topic: '安盈彩票官方免费版',
    source: '央视晚报',
    slug,
  }],
  byLegacyPath: { [legacy]: `content/2026/${slug}.md` },
  byNewPath: { [`content/2026/${slug}.md`]: legacy },
};

describe('slug utilities', () => {
  it('normalizes Unicode text and falls back to untitled', () => {
    assert.equal(slugify('  Hello Ｗorld!! '), 'hello-world');
    assert.equal(slugify('!!!'), 'untitled');
    assert.equal(slugify('一二三四五六', 3), '一二三');
  });

  it('builds and parses canonical slugs with deterministic hash', () => {
    const built = buildContentSlug({ year: 2026, column: '财经分析', topic: '安盈彩票官方免费版' }, legacy);
    assert.equal(built, slug);
    assert.deepEqual(parseContentSlug(built), { year: 2026, hash: shortHash(legacy) });
    assert.equal(parseContentSlug('invalid-slug'), null);
    assert.equal(shortHash(legacy), shortHash(legacy));
    assert.throws(() => shortHash(legacy, 0), RangeError);
    assert.throws(() => shortHash(legacy, 65), RangeError);
    assert.throws(() => buildContentSlug({ year: -1, column: 'a', topic: 'b' }, legacy), RangeError);
  });
});

describe('relative path safety', () => {
  it('normalizes safe relative paths and rejects traversal payloads', () => {
    assert.equal(normalizeRelativePath('content/2026/a.md'), 'content/2026/a.md');
    assert.equal(normalizeRelativePath('content\\2026\\a.md'), 'content/2026/a.md');
    assert.equal(normalizeRelativePath('./content//a.md'), 'content/a.md');
    assert.equal(normalizeRelativePath(''), null);
    for (const payload of PATH_TRAVERSAL_CASES) {
      assert.equal(normalizeRelativePath(payload), null, payload);
      assert.throws(() => assertSafeRelativePath(payload), /Unsafe or invalid relative path/, payload);
    }
  });

  it('confines resolved paths to the root directory', () => {
    const root = '/tmp/aukad-root-test';
    assert.equal(resolveWithinRoot(root, 'content/a.md'), '/tmp/aukad-root-test/content/a.md');
    assert.throws(() => resolveWithinRoot(root, '../escape.md'), /traversal|Unsafe/i);
    assert.throws(() => assertPipelineRelativePath('../escape.md'), /traversal|Unsafe/i);
    assert.throws(() => assertSafeOutputPath('/etc/passwd'), /Unsafe|absolute/i);
  });
});
