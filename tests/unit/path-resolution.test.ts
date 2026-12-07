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

describe('migration map and path resolution', () => {
  const map = validateMigrationMap(sampleMap);

  it('rebuilds lookup maps and rejects duplicate or unsafe entries', () => {
    assert.equal(map.count, 1);
    assert.equal(map.byLegacyPath[legacy], `content/2026/${slug}.md`);
    assert.equal(verifiesSlugHash(map.entries[0]), true);
    assert.deepEqual(listYears(map), [2026]);
    assert.equal(listByYear(map, 2026).length, 1);
    assert.throws(() => validateMigrationMap({ entries: [sampleMap.entries[0], sampleMap.entries[0]] }), /Duplicate legacyPath/);
    assert.throws(() => validateMigrationMap({
      ...sampleMap,
      entries: [{ ...sampleMap.entries[0], newPath: '../escape.md' }],
    }), /unsafe path/);
    assert.throws(() => validateMigrationMap({ entries: 'not-array' }), TypeError);
    assert.throws(() => loadMigrationMap('no-map.json'), /Unable to read migration map/);
  });

  it('resolves legacy, canonical and convention paths', () => {
    const fromLegacy = resolveContentPath(legacy, map);
    assert.equal(fromLegacy.ok, true);
    assert.equal(fromLegacy.kind, 'legacy');
    assert.equal(fromLegacy.year, 2026);
    assert.equal(getNewPath(legacy, map), `content/2026/${slug}.md`);
    assert.equal(getLegacyPath(`content/2026/${slug}.md`, map), legacy);

    assert.equal(resolveCanonicalPath(`content/2026/${slug}.md`, map).kind, 'canonical');
    assert.equal(resolveLegacyPath(legacy, map).kind, 'legacy');
    assert.equal(resolveLegacyPath('missing.md', map).error?.code, 'not_found');

    const convention = resolveContentPath('content/2026/2026-手动新建-测试-abcdef12.md', map);
    assert.equal(convention.ok, true);
    assert.equal(convention.kind, 'convention');
  });

  it('returns structured errors for empty, unsafe, wrong-extension and missing paths', () => {
    assert.equal(resolveContentPath('', map).error?.code, 'invalid_path');
    assert.equal(resolveContentPath('../outside.md', map).error?.code, 'unsafe_path');
    assert.equal(resolveContentPath('2026专栏：主题-来源.txt', map).error?.code, 'invalid_extension');
    assert.equal(resolveContentPath('2026专栏：未知-来源.md', map).error?.code, 'not_found');
  });
});
