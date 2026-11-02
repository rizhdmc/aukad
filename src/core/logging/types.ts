export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogFormat = 'text' | 'json';

export interface LogRecord {
  timestamp: string;
  level: LogLevel;
  event: string;
  message: string;
  stage?: string;
  file?: string;
  line?: number;
  code?: string;
  details?: Record<string, unknown>;
}

export interface Logger {
  readonly level: LogLevel;
  readonly format: LogFormat;
  debug(event: string, message: string, context?: LogContext): void;
  info(event: string, message: string, context?: LogContext): void;
  warn(event: string, message: string, context?: LogContext): void;
  error(event: string, message: string, context?: LogContext): void;
  records(): readonly LogRecord[];
}

export interface LogContext {
  stage?: string;
  file?: string;
  line?: number;
  code?: string;
  details?: Record<string, unknown>;
}

export interface LoggerOptions {
  level?: LogLevel;
  format?: LogFormat;
  sink?: (line: string, record: LogRecord) => void;
  clock?: () => string;
}
