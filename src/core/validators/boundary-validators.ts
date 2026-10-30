import { basename } from 'node:path';
import { decodeUtf8 } from '../frontmatter/parse.ts';
import type { ContentSchema } from '../frontmatter/types.ts';

export type BoundaryErrorCode =
  | 'empty_filename'
  | 'invalid_extension'
  | 'malformed_filename'
  | 'empty_field'
  | 'invalid_utf8'
  | 'bom_present'
  | 'empty_body'
  | 'duplicate_slug'
  | 'duplicate_canonical_path';

export interface BoundaryError {
  file: string;
  code: BoundaryErrorCode;
  message: string;
  field?: string;
  relatedFile?: string;
}

export interface ContentDocumentInput {
  file: string;
  buffer: Buffer | Uint8Array | string;
}

export interface BoundaryValidationResult {
  valid: boolean;
  filesChecked: number;
  errors: BoundaryError[];
  /** map of slug -> first file owning it */
  slugs: Map<string, string>;
  /** map of canonical_path -> first file owning it */
  canonicalPaths: Map<string, string>;
  /** map of file -> frontmatter fields, for successful documents */
  fieldsByFile: Map<string, Record<string, string>>;
  bodyByFile: Map<string, string>;
}

export interface BoundaryValidationOptions {
  schema: ContentSchema;
  parseFilename?: (filename: string) =>
    | { ok: true; item: { year: number | null; column: string; topic: string; source: string } }
    | { ok: false; error: { code: string; message: string } };
}

function isExcluded(file: string, schema: ContentSchema): boolean {
  const name = basename(file);
  return schema['x-validation'].excludeFiles.some((excluded) => excluded.toLowerCase() === name.toLowerCase());
}

/**
 * Run all cross-document and encoding boundary checks against a batch of content files:
 * filename parsing, UTF-8/BOM, empty body, duplicate slug and duplicate canonical_path.
 */
