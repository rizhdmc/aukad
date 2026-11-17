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

