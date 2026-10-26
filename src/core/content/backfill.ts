import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseFilename } from '../inventory/parse-filename.ts';
import type { ContentRules } from '../inventory/types.ts';
import { buildContentSlug, shortHash } from '../path-utils/slug.ts';
import { parseFrontmatterFields, serializeContentFrontmatter } from '../frontmatter/parse.ts';
import { DEFAULT_SCHEMA_PATH, loadSchema } from '../frontmatter/schema.ts';
import type { ContentSchema } from '../frontmatter/types.ts';
import { validateContentBoundaries } from '../validators/boundary-validators.ts';
import { isValidIsoDate } from '../validators/field-validators.ts';

export interface BackfillOptions {
  rootDir?: string;
  rules: ContentRules;
  schemaPath?: string;
  schema?: ContentSchema;
  contentDir?: string;
  status?: 'draft' | 'review' | 'published' | 'archived';
  date?: string;
  /** Move legacy root Markdown files to canonical paths instead of keeping copies. */
  move?: boolean;
  dryRun?: boolean;
}

export interface BackfillDocument {
  legacyPath: string;
  canonicalPath: string;
  slug: string;
  fields: Record<string, string>;
  content: string;
}

export interface BackfillResult {
  documents: BackfillDocument[];
  errors: Array<{ file: string; code: string; message: string }>;
  moved: number;
  written: number;
  skipped: number;
  byYear: Record<string, number>;
}

