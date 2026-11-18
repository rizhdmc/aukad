export interface NormalizeOptions {
  /** Remove Unicode combining marks in addition to format/invisible characters. */
  stripCombiningMarks?: boolean;
  /** Preserve case instead of lowercasing. */
  preserveCase?: boolean;
}

export interface TokenizeOptions extends NormalizeOptions {
  /** Length of the sliding window over CJK characters. Default: 2. */
  cjkBigramSize?: number;
}

export interface FingerprintOptions extends TokenizeOptions {
  /** Number of tokens per shingle. Default: 3. */
  shingleSize?: number;
}
