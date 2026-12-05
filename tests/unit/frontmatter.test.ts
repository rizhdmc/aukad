import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FrontmatterSyntaxError,
  decodeUtf8,
  loadSchema,
  parseContentDocument,
  parseFrontmatterFields,
  serializeContentFrontmatter,
  validateDocumentFile,
  validateSchema,
} from '../../src/core/frontmatter/index.ts';
import {
  bomDocument,
  invalidUtf8Document,
  loadProjectSchema,
  minimalFrontmatter,
} from '../fixtures/exception-fixtures.ts';
