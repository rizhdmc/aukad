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

function inRanges(ranges: Span[], index: number): boolean {
  return ranges.some((range) => index >= range.start && index < range.end);
}

function trimTarget(raw: string): string {
  let target = raw.trim();
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1).trim();
  // Strip an optional Markdown link title: "...", '...', (...)
  const titleMatch = /^(.*?)\s+(?:"[^"]*"|'[^']*'|\([^)]*\))$/.exec(target);
  if (titleMatch) target = titleMatch[1].trim();
  return target;
}

const INLINE_LINK = /!?\[(?:[^\[\]]|\[[^\[\]]*\])*\]\(\s*(<[^>\n]*>|[^)\s]*(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?)\s*\)/g;
const REFERENCE_DEFINITION = /^\s{0,3}\[([^\]]+)\]:\s*(\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/gm;
const AUTOLINK = /<(?:https?:\/\/|mailto:)[^>\s]+>/g;
const BARE_URL = /[A-Za-z][A-Za-z0-9+.-]{1,31}:\/\/[^\s<>"'`)\]}，。！？：；、（）【】《》“”‘’]+/g;

/**
 * Extract Markdown links/images, reference definitions, autolinks, and bare URLs
 * from a document while excluding fenced code blocks and inline code spans.
 * Overlapping occurrences (e.g. a URL inside a Markdown link) are deduplicated
 * in favour of the more specific Markdown construct.
 */
export function extractLinkOccurrences(text: string): RawLinkOccurrence[] {
  const fences = findFencedCodeRanges(text);
  const inlineCode: Span[] = [];
  for (const match of text.matchAll(/`+[^`\n]*`+/g)) {
    if (match.index !== undefined) inlineCode.push({ start: match.index, end: match.index + match[0].length });
  }
  const isIgnored = (index: number) => inRanges(fences, index) || inRanges(inlineCode, index);

  const candidates: Array<RawLinkOccurrence & { priority: number; start: number; end: number }> = [];
  const push = (
    match: RegExpExecArray,
    kind: LinkKind,
    rawTarget: string,
    priority: number,
  ) => {
    const start = match.index;
    const end = start + match[0].length;
    if (isIgnored(start) || isIgnored(end - 1)) return;
    const pos = positionAt(text, start);
    candidates.push({
      ...pos,
      kind,
      raw: match[0],
      target: trimTarget(rawTarget),
      priority,
      start,
      end,
    });
  };

  for (const match of text.matchAll(INLINE_LINK)) {
    push(match, match[0].startsWith('!') ? 'image' : 'markdown', match[1], 3);
  }
  for (const match of text.matchAll(REFERENCE_DEFINITION)) {
    push(match, 'reference_definition', match[2], 3);
  }
  for (const match of text.matchAll(AUTOLINK)) {
    push(match, 'autolink', match[0].slice(1, -1), 2);
  }
  for (const match of text.matchAll(BARE_URL)) {
    push(match, 'bare_url', match[0], 1);
  }

  candidates.sort((a, b) => a.start - b.start || b.priority - a.priority);
  const kept: RawLinkOccurrence[] = [];
  let lastEnd = -1;
  for (const candidate of candidates) {
    if (candidate.start < lastEnd) continue;
    const { priority: _p, start: _s, end, ...occurrence } = candidate;
    kept.push(occurrence);
    lastEnd = end;
  }
  return kept;
}
