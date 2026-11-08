import { NormalizationError } from '../errors/index.ts';
import type { Logger } from '../logging/index.ts';
import type { ParsedDocument } from './parse.ts';

export interface NormalizedDocument {
  file: string;
  year: number | null;
  column: string;
  topic: string;
  source: string;
  title: string;
  headings: ParsedDocument['headings'];
  headingCount: number;
  warnings: ParsedDocument['filename']['warnings'];
}

