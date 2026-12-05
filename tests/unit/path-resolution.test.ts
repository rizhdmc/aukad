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
