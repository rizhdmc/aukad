import { FrontmatterSyntaxError, parseContentDocument } from './parse.ts';
import { coerceScalar, checkConstraints, isValidDateValue, isValidSlug, isSafeCanonicalPath } from '../validators/field-validators.ts';
import type {
  ContentFrontmatter,
  ContentSchema,
  FrontmatterIssue,
  FrontmatterIssueCode,
  FrontmatterValidationResult,
  ParsedContentDocument,
} from './types.ts';

export interface ValidateDocumentOptions {
  /** Expected year derived from the filename (when available). */
  expectedYear?: number | null;
  /** Validate filename with parseFilename and report parse failures as issues. */
  filenameRule?: (filename: string) => { ok: true; item: { year: number | null } } | { ok: false; error: { code: string; message: string } };
}

function issue(code: FrontmatterIssueCode, message: string, field?: string): FrontmatterIssue {
  return field ? { code, field, message } : { code, message };
}

/** Validate a parsed document against the content schema and document-level invariants. */
export function validateParsedDocument(
  document: ParsedContentDocument,
  schema: ContentSchema,
  options: ValidateDocumentOptions = {},
): FrontmatterValidationResult {
  const issues: FrontmatterIssue[] = [];
  const validation = schema['x-validation'];

  if (!document.validUtf8) {
    issues.push(issue('invalid_utf8', 'Document is not valid UTF-8'));
  }
  if (document.hasBom && !validation.allowBom) {
    issues.push(issue('bom_present', 'UTF-8 BOM is not allowed'));
  }
  if (!document.hasFrontmatter) {
    issues.push(issue('missing_frontmatter', 'Document is missing frontmatter block'));
  }
  if (document.body.trim().length < validation.minBodyLength) {
    issues.push(issue('empty_body', 'Document body is empty'));
  }

  if (options.filenameRule) {
    const parsed = options.filenameRule(document.file);
    if (!parsed.ok) {
      issues.push(issue('invalid_value', `Filename validation failed (${parsed.error.code}): ${parsed.error.message}`));
    } else if (validation.requireFilenameYearMatch && parsed.ok && parsed.item.year !== null &&
               document.fields.year !== undefined && document.fields.year !== String(parsed.item.year)) {
      issues.push(issue('year_mismatch', `Frontmatter year "${document.fields.year}" does not match filename year ${parsed.item.year}`, 'year'));
    }
  } else if (options.expectedYear !== undefined && options.expectedYear !== null && document.fields.year !== undefined &&
             validation.requireFilenameYearMatch && document.fields.year !== String(options.expectedYear)) {
    issues.push(issue('year_mismatch', `Frontmatter year "${document.fields.year}" does not match filename year ${options.expectedYear}`, 'year'));
  }

  const values: Record<string, string | number | boolean> = {};
  for (const key of schema.required) {
    if (document.fields[key] === undefined || document.fields[key].trim() === '') {
      issues.push(issue('missing_field', `Missing required frontmatter field: ${key}`, key));
    }
  }

  for (const [key, raw] of Object.entries(document.fields)) {
    const property = schema.properties[key];
    if (!property) continue;
    const coerced = coerceScalar(raw, property);
    if (!coerced.ok) {
      issues.push(issue('invalid_type', `Field "${key}" must be ${property.type ?? 'string'}`, key));
      continue;
    }
    values[key] = coerced.value;
    if (property.format && typeof coerced.value === 'string' && !isValidDateValue(coerced.value, property.format)) {
      issues.push(issue('invalid_date', `Field "${key}" is not a valid ISO ${property.format}: "${coerced.value}"`, key));
      continue;
    }
    const constraintError = checkConstraints(coerced.value, property);
    if (constraintError) {
      issues.push(issue('invalid_value', `Field "${key}" ${constraintError}`, key));
    }
  }

  for (const dateField of validation.dateFields) {
    const value = values[dateField];
    const property = schema.properties[dateField];
    if (typeof value === 'string' && !isValidDateValue(value, property?.format)) {
      issues.push(issue('invalid_date', `Field "${dateField}" is not a valid ISO date: "${value}"`, dateField));
    }
  }

  if (typeof values.slug === 'string' && schema.properties.slug?.pattern && !isValidSlug(values.slug)) {
    // Schema pattern already reported invalid_value; suppress duplicate if present.
  }
  if (typeof values.canonical_path === 'string' && !isSafeCanonicalPath(values.canonical_path)) {
    if (!issues.some((i) => i.field === 'canonical_path' && i.code === 'invalid_value')) {
      issues.push(issue('unsafe_path', 'canonical_path must be a safe content/... path without traversal', 'canonical_path'));
    }
  }

  return {
    file: document.file,
    valid: issues.length === 0,
    document,
    values: values as Partial<ContentFrontmatter>,
    issues,
  };
}

/** Read a file from disk and validate its frontmatter, body, and encoding. */
export function validateDocumentFile(
  file: string,
  buffer: Buffer | Uint8Array | string,
  schema: ContentSchema,
  options: ValidateDocumentOptions = {},
): FrontmatterValidationResult {
  let document: ParsedContentDocument;
  try {
    document = parseContentDocument(file, buffer);
  } catch (error) {
    const syntaxError = error instanceof FrontmatterSyntaxError;
    return {
      file,
      valid: false,
      document: null,
      values: {},
      issues: [issue(syntaxError ? error.code : 'frontmatter_syntax', (error as Error).message)],
    };
  }
  return validateParsedDocument(document, schema, options);
}
