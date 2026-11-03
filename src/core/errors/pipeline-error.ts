import { EXIT_CODES, type ExitCode, type PipelineErrorCode, type PipelineStage } from './codes.ts';

/** Typed error carrying a stable code, pipeline stage, and unified exit code. */
export class PipelineError extends Error {
  readonly code: PipelineErrorCode;
  readonly stage: PipelineStage;
  readonly exitCode: ExitCode;
  readonly file?: string;
  readonly line?: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: PipelineErrorCode,
    message: string,
    options: {
      stage: PipelineStage;
      exitCode?: ExitCode;
      file?: string;
      line?: number;
      details?: Record<string, unknown>;
      cause?: unknown;
    },
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.code = code;
    this.stage = options.stage;
    this.exitCode = options.exitCode ?? EXIT_CODES.VALIDATION;
    this.file = options.file;
    this.line = options.line;
    this.details = options.details;
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      stage: this.stage,
      exitCode: this.exitCode,
      message: this.message,
      ...(this.file === undefined ? {} : { file: this.file }),
      ...(this.line === undefined ? {} : { line: this.line }),
      ...(this.details === undefined ? {} : { details: this.details }),
    };
  }
}

export class ConfigError extends PipelineError {
  constructor(message: string, options: { code?: 'config_invalid' | 'config_read' | 'runtime_invalid' | 'runtime_read'; file?: string; cause?: unknown } = {}) {
    super(options.code ?? 'config_invalid', message, {
      stage: 'config',
      exitCode: EXIT_CODES.USAGE,
      file: options.file,
      cause: options.cause,
    });
  }
}

export class PathTraversalError extends PipelineError {
  constructor(message: string, options: { file?: string; details?: Record<string, unknown> } = {}) {
    super('path_traversal', message, {
      stage: 'load',
      exitCode: EXIT_CODES.SECURITY,
      file: options.file,
      details: options.details,
    });
  }
}

export class InputError extends PipelineError {
  constructor(code: PipelineErrorCode, message: string, options: { file?: string; line?: number; stage?: PipelineStage; details?: Record<string, unknown>; cause?: unknown } = {}) {
    super(code, message, {
      code,
      stage: options.stage ?? 'parse',
      exitCode: EXIT_CODES.VALIDATION,
      file: options.file,
      line: options.line,
      details: options.details,
      cause: options.cause,
    });
  }
}

export class NormalizationError extends PipelineError {
  constructor(message: string, options: { file?: string; details?: Record<string, unknown> } = {}) {
    super('normalization_failed', message, {
      stage: 'normalize',
      exitCode: EXIT_CODES.VALIDATION,
      file: options.file,
      details: options.details,
    });
  }
}

export class StrictModeError extends PipelineError {
  constructor(message: string, options: { issues?: unknown[]; details?: Record<string, unknown> } = {}) {
    super('strict_validation_failed', message, {
      stage: 'index',
      exitCode: EXIT_CODES.VALIDATION,
      details: { ...options.details, ...(options.issues === undefined ? {} : { issues: options.issues }) },
    });
  }
}

export class WriteError extends PipelineError {
  constructor(message: string, options: { file?: string; cause?: unknown } = {}) {
    super('write_failed', message, {
      stage: 'write',
      exitCode: EXIT_CODES.IO,
      file: options.file,
      cause: options.cause,
    });
  }
}

export function isPipelineError(error: unknown): error is PipelineError {
  return error instanceof PipelineError;
}

export function exitCodeForError(error: unknown): ExitCode {
  if (isPipelineError(error)) return error.exitCode;
  return EXIT_CODES.IO;
}

/** Produce a single-line or multi-line human-readable diagnostic for a typed error. */
export function formatPipelineError(error: unknown): string {
  if (!isPipelineError(error)) {
    return `Unexpected error: ${error instanceof Error ? error.message : String(error)}`;
  }
  const location = [error.file, error.line === undefined ? undefined : `line ${error.line}`]
    .filter(Boolean)
    .join(':');
  return `[${error.code}] ${location ? `${location}: ` : ''}${error.message}`;
}
