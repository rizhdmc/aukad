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

