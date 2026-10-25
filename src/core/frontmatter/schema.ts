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

/** Validate the structure of a parsed content schema before using it. */
export function validateSchema(raw: unknown): ContentSchema {
  if (!isRecord(raw)) {
    throw new TypeError('Content schema must be an object');
  }
  if (!Number.isInteger(raw.version)) {
    throw new TypeError('Content schema must define an integer version');
  }
  if (raw.type !== 'object' || !Array.isArray(raw.required) || !raw.required.every((r) => typeof r === 'string')) {
    throw new TypeError('Content schema must be an object schema with required string fields');
  }
  if (!isRecord(raw.properties)) {
    throw new TypeError('Content schema must define "properties"');
  }
  for (const [key, prop] of Object.entries(raw.properties)) {
    if (!isRecord(prop)) {
      throw new TypeError(`Schema property "${key}" must be an object`);
    }
    if (prop.type !== undefined && !['string', 'integer', 'number', 'boolean'].includes(String(prop.type))) {
      throw new TypeError(`Schema property "${key}" has unsupported type`);
    }
    if (prop.pattern !== undefined) {
      try {
        new RegExp(prop.pattern, 'u');
      } catch (error) {
        throw new TypeError(`Schema property "${key}" has invalid pattern: ${(error as Error).message}`);
      }
    }
  }
  return {
    $schema: typeof raw.$schema === 'string' ? raw.$schema : undefined,
    $id: typeof raw.$id === 'string' ? raw.$id : undefined,
    title: typeof raw.title === 'string' ? raw.title : undefined,
    description: typeof raw.description === 'string' ? raw.description : undefined,
    version: raw.version as number,
    type: 'object',
    required: raw.required as string[],
    additionalProperties: raw.additionalProperties !== false,
    properties: raw.properties as Record<string, SchemaProperty>,
    'x-validation': validateValidationOptions(raw['x-validation']),
  };
}

export function loadSchema(schemaPath: string = DEFAULT_SCHEMA_PATH): ContentSchema {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(resolve(schemaPath), 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read content schema "${schemaPath}": ${(error as Error).message}`, {
      cause: error,
    });
  }
  return validateSchema(raw);
}
