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
