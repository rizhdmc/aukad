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
