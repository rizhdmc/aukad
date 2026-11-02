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
