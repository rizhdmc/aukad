import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ContentSchema, ContentSchemaValidation, SchemaProperty } from './types.ts';

export const DEFAULT_SCHEMA_PATH = 'config/content-schema.json';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

