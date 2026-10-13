export interface FilenameRules {
  columnSeparator: string;
  sourceSeparator: string;
  yearDigits: number;
  minYear: number;
  maxYear: number;
}

export interface ContentRules {
  version: number;
  rootDir: string;
  outputPath: string;
  fileExtension: string;
  filename: FilenameRules;
  strict: boolean;
}

export interface InventoryWarning {
  code: 'missing_year' | 'year_out_of_range' | 'suspicious_year_prefix';
  message: string;
}

export interface InventoryItem {
  file: string;
  year: number | null;
  column: string;
  topic: string;
  source: string;
  warnings: InventoryWarning[];
}

export type InventoryErrorCode =
  | 'empty_filename'
  | 'invalid_extension'
  | 'malformed_filename'
  | 'empty_field';

export interface InventoryError {
  file: string;
  code: InventoryErrorCode;
  message: string;
}

export interface InventoryStats {
  totalFiles: number;
  parsed: number;
  skipped: number;
  warningCount: number;
  byYear: Record<string, number>;
  byColumn: Record<string, number>;
  bySource: Record<string, number>;
}

export interface ContentManifest {
  version: number;
  generatedAt: string;
  rootDir: string;
  rulesVersion: number;
  items: InventoryItem[];
  errors: InventoryError[];
  stats: InventoryStats;
}
