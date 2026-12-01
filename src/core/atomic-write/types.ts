export interface AtomicWriteOptions {
  /** Use a unique temp file in the target directory and rename into place. */
  atomic?: boolean;
  /** Restore the previous target contents if the write fails after a rename. */
  rollback?: boolean;
  /** Include a trailing newline (default: true). */
  trailingNewline?: boolean;
}

export interface AtomicWriteResult {
  path: string;
  bytes: number;
  tempPath?: string;
  rolledBack: boolean;
  backupCreated: boolean;
}
