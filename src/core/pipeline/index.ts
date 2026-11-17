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
