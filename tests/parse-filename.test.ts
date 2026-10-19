import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFilename, validateRules } from '../src/core/inventory/parse-filename.ts';
import type { ContentRules } from '../src/core/inventory/types.ts';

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
