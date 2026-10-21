import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseFilename, validateRules } from './parse-filename.ts';
import type {
  ContentManifest,
  ContentRules,
  InventoryError,
  InventoryItem,
  InventoryStats,
} from './types.ts';

export function loadRules(configPath: string): ContentRules {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read config "${configPath}": ${(error as Error).message}`, {
      cause: error,
    });
  }
  validateRules(raw as ContentRules);
  return raw as ContentRules;
}

export function scanMarkdownFiles(rootDir: string, extension: string): string[] {
  const ext = extension.toLowerCase();
  return readdirSync(rootDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(ext))
    .map((entry) => entry.name)
    .sort();
}

function countBy(keys: Array<string | null>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const key of keys) {
    if (key === null) continue;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function buildStats(items: InventoryItem[], errors: InventoryError[], totalFiles: number): InventoryStats {
  const warningCount = items.reduce((sum, item) => sum + item.warnings.length, 0);
  return {
    totalFiles,
    parsed: items.length,
    skipped: errors.length,
    warningCount,
    byYear: countBy(items.map((item) => (item.year === null ? null : String(item.year)))),
    byColumn: countBy(items.map((item) => item.column)),
    bySource: countBy(items.map((item) => item.source)),
  };
}

export interface BuildOptions {
  rootDir?: string;
  generatedAt?: string;
}

export function buildManifest(rules: ContentRules, options: BuildOptions = {}): ContentManifest {
  validateRules(rules);
  const rootDir = resolve(options.rootDir ?? rules.rootDir);
  const files = scanMarkdownFiles(rootDir, rules.fileExtension);
  const items: InventoryItem[] = [];
  const errors: InventoryError[] = [];

  for (const file of files) {
    const result = parseFilename(file, rules);
    if (result.ok) items.push(result.item);
    else errors.push(result.error);
  }

  return {
    version: rules.version,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    rootDir,
    rulesVersion: rules.version,
    items,
    errors,
    stats: buildStats(items, errors, files.length),
  };
}

export function writeManifest(manifest: ContentManifest, outputPath: string): void {
  const target = isAbsolute(outputPath) ? outputPath : resolve(outputPath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

export interface RunOptions extends BuildOptions {
  configPath?: string;
  outputPath?: string;
}

export function runInventory(options: RunOptions = {}): ContentManifest {
  const configPath = resolve(options.configPath ?? 'config/content-rules.json');
  const rules = loadRules(configPath);
  const manifest = buildManifest(rules, options);
  const outputPath = options.outputPath ?? rules.outputPath;
  writeManifest(manifest, outputPath);
  return manifest;
}
