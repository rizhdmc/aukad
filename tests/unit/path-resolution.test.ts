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
