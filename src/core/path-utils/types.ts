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

