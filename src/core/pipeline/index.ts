import { EXIT_CODES, StrictModeError } from '../errors/index.ts';
import type { Logger } from '../logging/index.ts';
import type { PipelineMode } from './config.ts';
import type { NormalizedDocument } from './normalize.ts';
import type { ParseOutcome } from './parse.ts';

export interface IndexedIssue {
  file: string;
  code: string;
  stage: string;
  message: string;
}

export interface PipelineIndex {
  version: number;
  generatedAt: string;
  mode: PipelineMode;
  rootDir: string;
  documents: NormalizedDocument[];
  issues: IndexedIssue[];
  stats: {
    totalFiles: number;
    parsed: number;
    failed: number;
    warningCount: number;
    headingCount: number;
    byYear: Record<string, number>;
    byColumn: Record<string, number>;
    bySource: Record<string, number>;
  };
}

export interface IndexOptions {
  version: number;
  generatedAt?: string;
  mode: PipelineMode;
  rootDir: string;
  logger: Logger;
}

function countBy(values: Array<string | null>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) {
    if (value === null) continue;
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}

/** Combine parse outcomes with normalized documents into a deterministic index. */
export function buildIndex(
  outcomes: ParseOutcome[],
  documents: NormalizedDocument[],
  options: IndexOptions,
): PipelineIndex {
  const issues: IndexedIssue[] = outcomes
    .filter((outcome): outcome is Extract<ParseOutcome, { ok: false }> => !outcome.ok)
    .map(({ error }) => ({
      file: error.file ?? '',
      code: error.code,
      stage: error.stage,
      message: error.message,
    }));

  for (const doc of documents) {
    for (const warning of doc.warnings) {
      issues.push({ file: doc.file, code: warning.code, stage: 'normalize', message: warning.message });
    }
  }

  const stats = {
    totalFiles: outcomes.length,
    parsed: documents.length,
    failed: outcomes.length - documents.length,
    warningCount: documents.reduce((sum, doc) => sum + doc.warnings.length, 0),
    headingCount: documents.reduce((sum, doc) => sum + doc.headingCount, 0),
    byYear: countBy(documents.map((doc) => (doc.year === null ? null : String(doc.year)))),
    byColumn: countBy(documents.map((doc) => doc.column)),
    bySource: countBy(documents.map((doc) => doc.source)),
  };

  options.logger.info('index_complete', `Indexed ${stats.parsed}/${stats.totalFiles} document(s)`, {
    stage: 'index',
    details: { failed: stats.failed, warnings: stats.warningCount, headings: stats.headingCount },
  });

  return {
    version: options.version,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    mode: options.mode,
    rootDir: options.rootDir,
    documents,
    issues,
    stats,
  };
}

/** Assert that strict mode has no blocking validation issues. */
export function assertStrictIndex(index: PipelineIndex): void {
  if (index.mode !== 'strict') return;
  const blocking = index.issues.filter((issue) => issue.stage === 'parse');
  if (blocking.length > 0) {
    throw new StrictModeError(`Strict mode failed with ${blocking.length} validation error(s)`, {
      issues: blocking,
      details: { exitCode: EXIT_CODES.VALIDATION },
    });
  }
}
