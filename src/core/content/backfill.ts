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

interface Candidate {
  legacyPath: string;
  canonicalPath: string;
  year: number;
  column: string;
  topic: string;
  source: string;
  slug: string;
  body: string;
  fields: Record<string, string>;
  alreadyCanonical: boolean;
}

/** Derive a valid ISO date from a filename year, keeping the documented fallback. */
export function derivePublicationDate(year: number, explicitDate?: string): string {
  if (explicitDate !== undefined) {
    if (!isValidIsoDate(explicitDate)) {
      throw new TypeError(`Invalid date "${explicitDate}": expected YYYY-MM-DD`);
    }
    return explicitDate;
  }
  const candidate = `${year}-01-01`;
  return isValidIsoDate(candidate) ? candidate : '2026-01-01';
}

const FRONTMATTER_ORDER = [
  'title', 'year', 'section', 'source', 'slug', 'canonical_path', 'status',
  'date', 'created_at', 'published_at', 'updated_at', 'topic', 'original_title', 'migrated_from',
];

/**
 * Build a schema-compliant backfill plan for all legacy root Markdown files.
 * Existing frontmatter values are preserved when valid; required fields are derived from the filename.
 */
