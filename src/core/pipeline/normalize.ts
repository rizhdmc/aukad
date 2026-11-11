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

export interface NormalizeOptions {
  logger: Logger;
}

/** Collapse whitespace in a heading while preserving Unicode letters and punctuation. */
export function normalizeHeadingText(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Derive a stable human-readable title from the first heading or filename topic. */
export function deriveTitle(document: ParsedDocument): string {
  const first = document.headings.find((heading) => heading.level === 1) ?? document.headings[0];
  const title = first ? normalizeHeadingText(first.text) : document.filename.topic;
  if (!title) {
    throw new NormalizationError('Unable to derive document title', { file: document.file });
  }
  return title;
}
