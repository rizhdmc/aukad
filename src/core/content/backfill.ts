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
export function buildBackfillPlan(options: BackfillOptions): BackfillResult {
  const rules = options.rules;
  const rootDir = resolve(options.rootDir ?? rules.rootDir);
  const schema = options.schema ?? loadSchema(options.schemaPath ?? DEFAULT_SCHEMA_PATH);
  const contentDir = (options.contentDir ?? 'content').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!contentDir || contentDir.includes('..')) throw new TypeError('contentDir must be a safe relative path');
  const status = options.status ?? 'published';
  const ext = rules.fileExtension.toLowerCase();
  const excluded = new Set(schema['x-validation'].excludeFiles.map((f) => f.toLowerCase()));
  const files = readdirSync(rootDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith(ext) && !excluded.has(e.name.toLowerCase()))
    .map((e) => e.name)
    .sort();

  const candidates: Candidate[] = [];
  const errors: Array<{ file: string; code: string; message: string }> = [];
  const byYear: Record<string, number> = {};

  for (const file of files) {
    const parsed = parseFilename(file, rules);
    if (!parsed.ok) {
      errors.push({ file, code: parsed.error.code, message: parsed.error.message });
      continue;
    }
    const item = parsed.item;
    const legacyPath = file;
    const year = item.year ?? 0;
    const raw = readFileSync(join(rootDir, file));
    let existing: { fields: Record<string, string>; body: string; hasFrontmatter: boolean };
    try {
      const decoded = new TextDecoder('utf-8', { fatal: true }).decode(
        raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf ? raw.subarray(3) : raw,
      );
      existing = parseFrontmatterFields(decoded);
    } catch (error) {
      errors.push({ file, code: 'frontmatter_syntax', message: (error as Error).message });
      continue;
    }

    const title = existing.fields.title || file.slice(0, -ext.length);
    const slug = existing.fields.slug || buildContentSlug({
      year,
      column: item.column,
      topic: item.topic,
      source: item.source,
    }, legacyPath);
    const canonicalPath = existing.fields.canonical_path ||
      `${contentDir}/${year === 0 ? 'undated' : String(year)}/${slug}${ext}`;
    const date = existing.fields.date || derivePublicationDate(year, options.date);
    const fields: Record<string, string> = {
      ...existing.fields,
      title,
      year: String(year),
      section: existing.fields.section || item.column,
      source: existing.fields.source || item.source,
      slug,
      canonical_path: canonicalPath,
      status: existing.fields.status || status,
      date,
      topic: existing.fields.topic || item.topic,
      original_title: existing.fields.original_title || title,
      migrated_from: existing.fields.migrated_from || legacyPath,
    };

    candidates.push({
      legacyPath,
      canonicalPath,
      year,
      column: item.column,
      topic: item.topic,
      source: item.source,
      slug,
      body: existing.body.replace(/^\uFEFF/, '').replace(/^\n+/, ''),
      fields,
      alreadyCanonical: false,
    });
    byYear[String(year)] = (byYear[String(year)] ?? 0) + 1;
  }

  const boundary = validateContentBoundaries(
    candidates.map((c) => ({
      file: c.legacyPath,
      buffer: serializeContentFrontmatter(c.fields, FRONTMATTER_ORDER) + '\n\n' + c.body,
    })),
    { schema, parseFilename: (f) => parseFilename(f, rules) },
  );
  for (const err of boundary.errors) {
    if (err.code === 'duplicate_slug' || err.code === 'duplicate_canonical_path') {
      errors.push({ file: err.file, code: err.code, message: err.message });
    }
  }

  const documents: BackfillDocument[] = candidates.map((c) => {
    const content = `${serializeContentFrontmatter(c.fields, FRONTMATTER_ORDER)}\n\n${c.body}${c.body.endsWith('\n') ? '' : '\n'}`;
    return {
      legacyPath: c.legacyPath,
      canonicalPath: c.canonicalPath,
      slug: c.slug,
      fields: c.fields,
      content,
    };
  });

  return { documents, errors, moved: 0, written: 0, skipped: 0, byYear };
}

/** Apply a backfill plan by writing (or moving) canonical Markdown documents. */
export function applyBackfillPlan(root: string, plan: BackfillResult, options: { move?: boolean; dryRun?: boolean } = {}): BackfillResult {
  const rootDir = resolve(root);
  let moved = 0;
  let written = 0;
  let skipped = 0;
  for (const doc of plan.documents) {
    const target = resolve(rootDir, doc.canonicalPath);
    if (!target.startsWith(rootDir + '\\') && !target.startsWith(rootDir + '/')) {
      throw new Error(`Refusing to write outside root: "${doc.canonicalPath}"`);
    }
    if (options.dryRun) {
      written++;
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    const source = resolve(rootDir, doc.legacyPath);
    if (source === target) {
      skipped++;
      continue;
    }
    if (options.move) {
      writeFileSync(target, doc.content, 'utf8');
      if (source !== target) renameSync(source, target);
      moved++;
    } else {
      writeFileSync(target, doc.content, 'utf8');
      written++;
    }
  }
  return { ...plan, moved, written, skipped };
}

export function shortSlugHash(input: string): string {
  return shortHash(input);
}
