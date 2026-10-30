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
export function validateContentBoundaries(
  inputs: ContentDocumentInput[],
  options: BoundaryValidationOptions,
): BoundaryValidationResult {
  const { schema, parseFilename } = options;
  const validation = schema['x-validation'];
  const errors: BoundaryError[] = [];
  const slugs = new Map<string, string>();
  const canonicalPaths = new Map<string, string>();
  const fieldsByFile = new Map<string, Record<string, string>>();
  const bodyByFile = new Map<string, string>();
  const seenFiles = new Set<string>();
  let filesChecked = 0;

  for (const input of inputs) {
    const file = input.file;
    if (isExcluded(file, schema)) continue;
    filesChecked++;
    if (seenFiles.has(file)) {
      errors.push({ file, code: 'malformed_filename', message: 'Duplicate filename entry in batch' });
      continue;
    }
    seenFiles.add(file);

    const add = (code: BoundaryErrorCode, message: string, field?: string, relatedFile?: string): void => {
      errors.push({ file, code, message, field, relatedFile });
    };

    if (typeof file !== 'string' || file.trim() === '') {
      add('empty_filename', 'Filename is empty');
      continue;
    }
    const expectedExt = '.md';
    if (!file.toLowerCase().endsWith(expectedExt)) {
      add('invalid_extension', `Expected extension ${expectedExt}`);
      continue;
    }
    if (parseFilename) {
      const parsed = parseFilename(file);
      if (!parsed.ok) {
        const code = (['empty_filename', 'invalid_extension', 'malformed_filename', 'empty_field'].includes(parsed.error.code)
          ? parsed.error.code
          : 'malformed_filename') as BoundaryErrorCode;
        add(code, parsed.error.message);
        continue;
      }
    }

    const decoded = decodeUtf8(input.buffer);
    if (!decoded.validUtf8) {
      add('invalid_utf8', 'Document is not valid UTF-8');
    }
    if (decoded.hasBom && !validation.allowBom) {
      add('bom_present', 'UTF-8 BOM is not allowed');
    }

    const bodyMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(decoded.text.replace(/^\uFEFF/, ''));
    if (!bodyMatch) {
      if (decoded.text.replace(/^\uFEFF/, '').trim().length < validation.minBodyLength) {
        add('empty_body', 'Document body is empty');
      }
      continue;
    }

    const body = bodyMatch[2].replace(/^\n+/, '');
    if (body.trim().length < validation.minBodyLength) {
      add('empty_body', 'Document body is empty');
    }

    const fields: Record<string, string> = {};
    for (const line of bodyMatch[1].split(/\r?\n/)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line);
      if (!m) continue;
      const raw = m[2].trim();
      if (raw.startsWith('"')) {
        try {
          const parsed = JSON.parse(raw);
          fields[m[1]] = typeof parsed === 'string' ? parsed : raw;
        } catch {
          fields[m[1]] = raw;
        }
      } else {
        fields[m[1]] = raw;
      }
    }
    fieldsByFile.set(file, fields);
    bodyByFile.set(file, body);

    if (validation.requireUniqueSlug && fields.slug) {
      const owner = slugs.get(fields.slug);
      if (owner) add('duplicate_slug', `Duplicate slug "${fields.slug}" (first seen in "${owner}")`, 'slug', owner);
      else slugs.set(fields.slug, file);
    }
    if (validation.requireUniqueCanonicalPath && fields.canonical_path) {
      const owner = canonicalPaths.get(fields.canonical_path);
      if (owner) {
        add('duplicate_canonical_path', `Duplicate canonical_path "${fields.canonical_path}" (first seen in "${owner}")`, 'canonical_path', owner);
      } else {
        canonicalPaths.set(fields.canonical_path, file);
      }
    }
  }

  return {
    valid: errors.length === 0,
    filesChecked,
    errors,
    slugs,
    canonicalPaths,
    fieldsByFile,
    bodyByFile,
  };
}
