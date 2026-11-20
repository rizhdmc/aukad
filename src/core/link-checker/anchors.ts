import { headingToAnchor } from '../text-normalization/index.ts';

export interface HeadingIndex {
  /** Exact lowercase anchor slugs present in the document. */
  slugs: Set<string>;
  /** Raw heading text preserved for diagnostics. */
  headings: string[];
}

/** Collect heading anchors from Markdown ATX/setext headings, skipping fenced code. */
export function collectHeadingAnchors(text: string): HeadingIndex {
  const slugs = new Set<string>();
  const headings: string[] = [];
  const lines = text.split(/\r?\n/);
  let fence: { char: string; length: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (fence === null) fence = { char: marker[0], length: marker.length };
      else if (marker[0] === fence.char && marker.length >= fence.length && /^\s{0,3}(`{3,}|~{3,})\s*$/.test(line)) fence = null;
      continue;
    }
    if (fence) continue;
    const atx = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (atx) {
      const title = atx[1].trim();
      headings.push(title);
      slugs.add(headingToAnchor(title));
      continue;
    }
    const underline = /^\s{0,3}(=+|-+)\s*$/.exec(line);
    if (underline && i > 0 && lines[i - 1].trim() !== '') {
      const title = lines[i - 1].trim();
      headings.push(title);
      slugs.add(headingToAnchor(title));
    }
  }
  return { slugs, headings };
}

/** Detect whether a percent-encoded anchor contains non-ASCII raw characters or malformed escapes. */
export function inspectAnchorEncoding(fragment: string): { encoded: boolean; malformed: boolean } {
  if (fragment === '') return { encoded: false, malformed: false };
  const malformed = /%(?![0-9a-fA-F]{2})/.test(fragment);
  const nonAscii = /[^\x20-\x7e]/.test(fragment);
  const hasPercent = /%[0-9a-fA-F]{2}/.test(fragment);
  return { encoded: hasPercent, malformed: malformed || nonAscii };
}

/** Decode an anchor fragment safely, returning null when percent-escapes are invalid. */
export function decodeAnchor(fragment: string): string | null {
  try {
    return decodeURIComponent(fragment);
  } catch {
    return null;
  }
}

