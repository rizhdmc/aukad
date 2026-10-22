import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parseFilename, validateRules } from '../inventory/parse-filename.ts';
import type { ContentRules, InventoryItem } from '../inventory/types.ts';
import { createMigratedDocument, extractDocumentMetadata, parseFrontmatter } from './document.ts';
import { DEFAULT_CONTENT_DIR, normalizeRelativePath, validateMigrationMap } from './path-resolver.ts';
import { buildContentSlug } from './slug.ts';
import type { MigrationEntry, MigrationMap } from './types.ts';

export interface MigrationPlanOptions {
  rootDir?: string;
  rules: ContentRules;
  contentDir?: string;
  generatedAt?: string;
}

export interface MigrationPlan {
  rootDir: string;
  contentDir: string;
  map: MigrationMap;
  documents: Array<{ legacyPath: string; newPath: string; content: string }>;
}

/** Build a deterministic migration plan from the legacy root Markdown files. */
export function buildMigrationPlan(options: MigrationPlanOptions): MigrationPlan {
  validateRules(options.rules);
  const rootDir = resolve(options.rootDir ?? options.rules.rootDir);
  const contentDir = normalizeRelativePath(options.contentDir ?? DEFAULT_CONTENT_DIR);
  if (!contentDir) {
    throw new TypeError('contentDir must be a safe relative path');
  }
  const ext = options.rules.fileExtension.toLowerCase();
  const entries: MigrationEntry[] = [];
  const documents: MigrationPlan['documents'] = [];
  const seenLegacy = new Set<string>();
  const seenNew = new Set<string>();

  const filenames = Array.from(new Set([
    ...requireReadDir(rootDir),
    ...requireReadDir(resolve(rootDir, contentDir)),
  ])).sort();

  for (const filename of filenames) {
    if (!filename.toLowerCase().endsWith(ext)) continue;
    const parsed = parseFilename(filename, options.rules);
    if (!parsed.ok) continue;
    const item: InventoryItem = parsed.item;
    const legacyPath = filename;
    if (seenLegacy.has(legacyPath)) continue;

    const slug = buildContentSlug({
      year: item.year ?? 0,
      column: item.column,
      topic: item.topic,
      source: item.source,
    }, legacyPath);
    const newPath = `${contentDir}/${item.year === null ? 'undated' : String(item.year)}/${slug}${ext}`;
    if (seenNew.has(newPath)) {
      throw new Error(`Slug collision while planning migration: "${newPath}"`);
    }
    seenLegacy.add(legacyPath);
    seenNew.add(newPath);

    const originalTitle = filename.slice(0, -ext.length);
    const metadata = {
      title: originalTitle,
      original_title: originalTitle,
      year: item.year ?? 0,
      column: item.column,
      topic: item.topic,
      source: item.source,
      slug,
      migrated_from: legacyPath,
    };

    const legacyFile = resolve(rootDir, legacyPath);
    const migratedFile = resolve(rootDir, newPath);
    const body = existsSync(legacyFile)
      ? readFileSync(legacyFile, 'utf8')
      : existsSync(migratedFile)
        ? parseMigratedBody(readFileSync(migratedFile, 'utf8'))
        : '';
    let content: string;
    try {
      const parsedExisting = parseFrontmatter(body);
      content = parsedExisting.hasFrontmatter
        ? body
        : createMigratedDocument(extractDocumentMetadata(metadata as unknown as Record<string, string>), body);
    } catch {
      content = createMigratedDocument(extractDocumentMetadata(metadata as unknown as Record<string, string>), body);
    }

    entries.push({
      legacyPath,
      newPath,
      originalTitle,
      year: item.year ?? 0,
      column: item.column,
      topic: item.topic,
      source: item.source,
      slug,
    });
    documents.push({ legacyPath, newPath, content });
  }

  entries.sort((a, b) => a.legacyPath.localeCompare(b.legacyPath, 'zh-CN'));
  documents.sort((a, b) => a.legacyPath.localeCompare(b.legacyPath, 'zh-CN'));
  const byLegacyPath: Record<string, string> = {};
  const byNewPath: Record<string, string> = {};
  for (const entry of entries) {
    byLegacyPath[entry.legacyPath] = entry.newPath;
    byNewPath[entry.newPath] = entry.legacyPath;
  }

  return {
    rootDir,
    contentDir,
    map: {
      version: 1,
      generatedAt: options.generatedAt ?? new Date().toISOString(),
      rulesVersion: options.rules.version,
      contentDir,
      slugStrategy: '<year>-<column>-<topic>-<sha256(legacyPath)[0..8]>',
      count: entries.length,
      entries,
      byLegacyPath,
      byNewPath,
    },
    documents,
  };
}

export function requireReadDir(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

function parseMigratedBody(content: string): string {
  try {
    return parseFrontmatter(content).body;
  } catch {
    return content;
  }
}

export interface ApplyMigrationOptions {
  rootDir: string;
  mapPath: string;
  dryRun?: boolean;
  deleteLegacy?: boolean;
}

export interface ApplyMigrationResult {
  migrated: number;
  skipped: number;
  deleted: number;
  entries: MigrationEntry[];
}

/** Apply a validated migration plan: write canonical files + map, optionally remove legacy files. */
export function applyMigrationPlan(plan: MigrationPlan, options: ApplyMigrationOptions): ApplyMigrationResult {
  const rootDir = resolve(options.rootDir);
  const mapPath = resolve(options.mapPath);
  const validated = validateMigrationMap(plan.map);
  let migrated = 0;
  let skipped = 0;
  let deleted = 0;

  for (const doc of plan.documents) {
    const target = resolve(rootDir, doc.newPath);
    if (!target.startsWith(rootDir + '\\') && !target.startsWith(rootDir + '/')) {
      throw new Error(`Refusing to write outside root: "${doc.newPath}"`);
    }
    const source = resolve(rootDir, doc.legacyPath);
    if (existsSync(target)) {
      skipped++;
    } else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, doc.content, 'utf8');
      migrated++;
    }
    if (options.deleteLegacy && existsSync(source) && source !== target) {
      if (existsSync(target)) {
        renameSync(source, target);
      }
      deleted++;
    }
  }

  if (!options.dryRun) {
    mkdirSync(dirname(mapPath), { recursive: true });
    writeFileSync(mapPath, JSON.stringify(validated, null, 2) + '\n', 'utf8');
  }
  return { migrated, skipped, deleted, entries: validated.entries };
}

export function getLegacyTitle(legacyPath: string, rules: ContentRules): string {
  return basename(legacyPath).slice(0, -rules.fileExtension.length);
}
