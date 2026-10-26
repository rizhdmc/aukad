export interface ContentFrontmatter {
  title: string;
  year: number;
  section: string;
  source: string;
  slug: string;
  canonical_path: string;
  status: 'draft' | 'review' | 'published' | 'archived';
  date?: string;
  created_at?: string;
  published_at?: string;
  updated_at?: string;
  topic?: string;
  original_title?: string;
  migrated_from?: string;
  [key: string]: string | number | boolean | undefined;
}

export interface SchemaProperty {
  type?: 'string' | 'integer' | 'number' | 'boolean';
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  format?: 'date' | 'date-time';
  enum?: string[];
}

export interface ContentSchemaValidation {
  encoding: 'utf-8';
  allowBom: boolean;
  minBodyLength: number;
  requireUniqueSlug: boolean;
  requireUniqueCanonicalPath: boolean;
  requireFilenameYearMatch: boolean;
  dateFields: string[];
  excludeFiles: string[];
}

export interface ContentSchema {
  $schema?: string;
  $id?: string;
  title?: string;
  description?: string;
  version: number;
  type: 'object';
  required: string[];
  additionalProperties: boolean;
  properties: Record<string, SchemaProperty>;
  'x-validation': ContentSchemaValidation;
}

export interface ParsedContentDocument {
  file: string;
  fields: Record<string, string>;
  body: string;
  hasFrontmatter: boolean;
  hasBom: boolean;
  validUtf8: boolean;
  /** Parsed frontmatter field values coerced to their schema JSON types. */
  values: Record<string, string | number | boolean>;
}

export type FrontmatterIssueCode =
  | 'invalid_utf8'
  | 'bom_present'
  | 'missing_frontmatter'
  | 'frontmatter_syntax'
  | 'duplicate_key'
  | 'empty_body'
  | 'missing_field'
  | 'invalid_type'
  | 'invalid_value'
  | 'invalid_date'
  | 'unsafe_path'
  | 'year_mismatch';

export interface FrontmatterIssue {
  code: FrontmatterIssueCode;
  field?: string;
  message: string;
}

export interface FrontmatterValidationResult {
  file: string;
  valid: boolean;
  document: ParsedContentDocument | null;
  values: Partial<ContentFrontmatter>;
  issues: FrontmatterIssue[];
}
