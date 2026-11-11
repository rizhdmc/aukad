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

/** Normalize parsed documents into index-ready records. */
export function normalizeDocuments(documents: ParsedDocument[], options: NormalizeOptions): NormalizedDocument[] {
  const normalized: NormalizedDocument[] = [];
  for (const doc of documents) {
    try {
      const title = deriveTitle(doc);
      normalized.push({
        file: doc.file,
        year: doc.filename.year,
        column: doc.filename.column,
        topic: doc.filename.topic,
        source: doc.filename.source,
        title,
        headings: doc.headings,
        headingCount: doc.headings.length,
        warnings: doc.filename.warnings,
      });
    } catch (error) {
      if (error instanceof NormalizationError) {
        options.logger.error('normalize_error', error.message, { stage: 'normalize', file: doc.file, code: error.code });
        throw error;
      }
      throw new NormalizationError(`Normalization failed for "${doc.file}": ${(error as Error).message}`, {
        file: doc.file,
        cause: error,
      });
    }
  }
  options.logger.info('normalize_complete', `Normalized ${normalized.length} document(s)`, {
    stage: 'normalize',
    details: { count: normalized.length },
  });
  return normalized;
}
