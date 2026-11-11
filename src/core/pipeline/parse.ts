import { decodeUtf8, FrontmatterSyntaxError } from '../frontmatter/parse.ts';
import type { ContentSchema } from '../frontmatter/types.ts';
import { InputError } from '../errors/index.ts';
import type { Logger } from '../logging/index.ts';
import type { ContentRules } from '../inventory/types.ts';
import { parseFilename } from '../inventory/parse-filename.ts';
import type { HeadingPolicy } from './config.ts';
import type { LoadedDocument } from './loader.ts';

export interface ParsedHeading {
  level: number;
  text: string;
  line: number;
}

export interface ParsedDocument {
  file: string;
  filename: {
    year: number | null;
    column: string;
    topic: string;
    source: string;
    warnings: Array<{ code: string; message: string }>;
  };
  text: string;
  validUtf8: boolean;
  hasBom: boolean;
  headings: ParsedHeading[];
}

export interface ParseOptions {
  rules: ContentRules;
  schema: ContentSchema;
  runtime: { allowBom: boolean; headings: HeadingPolicy };
  logger: Logger;
}
