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
export function findFencedCodeRanges(text: string): Span[] {
  const ranges: Span[] = [];
  const lines = text.split('\n');
  let cursor = 0;
  let fence: { char: string; length: number; start: number } | null = null;
  for (const line of lines) {
    const match = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (match) {
      const marker = match[1];
      if (fence === null) {
        fence = { char: marker[0], length: marker.length, start: cursor };
      } else if (marker[0] === fence.char && marker.length >= fence.length && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) {
        ranges.push({ start: fence.start, end: cursor + line.length });
        fence = null;
      }
    }
    cursor += line.length + 1;
  }
  if (fence !== null) ranges.push({ start: fence.start, end: text.length });
  return ranges;
}

function positionAt(text: string, index: number): { line: number; column: number } {
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lastNewline = i;
    }
  }
  return { line, column: index - lastNewline };
}

