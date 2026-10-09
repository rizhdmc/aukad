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

