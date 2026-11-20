import { headingToAnchor } from '../text-normalization/index.ts';

export interface HeadingIndex {
  /** Exact lowercase anchor slugs present in the document. */
  slugs: Set<string>;
  /** Raw heading text preserved for diagnostics. */
  headings: string[];
}

/** Collect heading anchors from Markdown ATX/setext headings, skipping fenced code. */
