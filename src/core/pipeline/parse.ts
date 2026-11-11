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

export type ParseOutcome =
  | { ok: true; document: ParsedDocument }
  | { ok: false; error: InputError };

/** Detect fenced code blocks so headings inside code samples are ignored. */
function fencedState(line: string, activeFence: string | null): string | null {
  const trimmed = line.trimStart();
  const match = /^(`{3,}|~{3,})/.exec(trimmed);
  if (!match) return activeFence;
  const marker = match[1];
  const char = marker[0];
  if (activeFence === null) return marker;
  return activeFence[0] === char && marker.length >= activeFence.length && trimmed.slice(marker.length).trim() === ''
    ? null
    : activeFence;
}

/** Extract ATX Markdown headings and validate level/emptiness rules. */
