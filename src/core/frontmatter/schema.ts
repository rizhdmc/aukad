import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ContentSchema, ContentSchemaValidation, SchemaProperty } from './types.ts';

export const DEFAULT_SCHEMA_PATH = 'config/content-schema.json';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validateValidationOptions(raw: unknown): ContentSchemaValidation {
  if (!isRecord(raw)) {
    throw new TypeError('Schema must define "x-validation" options');
  }
  if (raw.encoding !== 'utf-8') {
    throw new TypeError('Schema x-validation.encoding must be "utf-8"');
  }
  if (typeof raw.allowBom !== 'boolean') {
    throw new TypeError('Schema x-validation.allowBom must be a boolean');
  }
  if (!Number.isInteger(raw.minBodyLength) || (raw.minBodyLength as number) < 0) {
    throw new TypeError('Schema x-validation.minBodyLength must be a non-negative integer');
  }
  if (!Array.isArray(raw.dateFields) || !raw.dateFields.every((f) => typeof f === 'string')) {
    throw new TypeError('Schema x-validation.dateFields must be a string array');
  }
  if (!Array.isArray(raw.excludeFiles) || !raw.excludeFiles.every((f) => typeof f === 'string')) {
    throw new TypeError('Schema x-validation.excludeFiles must be a string array');
  }
  return {
    encoding: 'utf-8',
    allowBom: raw.allowBom,
    minBodyLength: raw.minBodyLength as number,
    requireUniqueSlug: raw.requireUniqueSlug !== false,
    requireUniqueCanonicalPath: raw.requireUniqueCanonicalPath !== false,
    requireFilenameYearMatch: raw.requireFilenameYearMatch !== false,
    dateFields: raw.dateFields as string[],
    excludeFiles: raw.excludeFiles as string[],
  };
}
