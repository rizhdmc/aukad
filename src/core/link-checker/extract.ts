import type { LinkKind } from './types.ts';

export interface RawLinkOccurrence {
  line: number;
  column: number;
  kind: LinkKind;
  raw: string;
  target: string;
}

interface Span {
  start: number;
  end: number;
}

/** Return index ranges of fenced code blocks (``` or ~~~) so links inside code are ignored. */
