import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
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
