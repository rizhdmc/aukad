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

