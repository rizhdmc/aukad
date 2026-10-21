export interface MigrationEntry {
  /** Original root-relative filename, e.g. "2026财经分析：安盈彩票官方免费版-央视晚报.md". */
  legacyPath: string;
  /** New canonical path relative to repository root, e.g. "content/2026/2026-财经分析-....md". */
  newPath: string;
  /** Original title preserved from the legacy filename (without extension). */
  originalTitle: string;
  year: number;
  column: string;
  topic: string;
  source: string;
  slug: string;
}

export interface MigrationMap {
  version: number;
  generatedAt: string;
  rulesVersion: number;
  contentDir: string;
  slugStrategy: string;
  count: number;
  entries: MigrationEntry[];
  byLegacyPath: Record<string, string>;
  byNewPath: Record<string, string>;
}

export type PathErrorCode =
  | 'invalid_path'
  | 'unsafe_path'
  | 'invalid_extension'
  | 'duplicate_entry'
  | 'not_found';

export interface PathError {
  code: PathErrorCode;
  message: string;
  input: string;
}

export type PathMatchKind = 'legacy' | 'canonical' | 'convention';

export interface PathResolution {
  ok: boolean;
  input: string;
  legacyPath?: string;
  newPath?: string;
  originalTitle?: string;
  year?: number;
  kind?: PathMatchKind;
  error?: PathError;
}

export interface DocumentMetadata {
  title: string;
  original_title: string;
  year: number;
  column: string;
  topic: string;
  source: string;
  slug: string;
  migrated_from: string;
}

export interface ParsedDocument {
  fields: Record<string, string>;
  body: string;
  hasFrontmatter: boolean;
}
