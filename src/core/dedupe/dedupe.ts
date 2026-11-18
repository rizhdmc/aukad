import { compareShingles, contentShingles, roundScore, stableHash, textFingerprint } from '../text-normalization/index.ts';
import type { DuplicateGroup, DuplicateKind, DuplicatePair, DedupeResult } from './types.ts';

export interface DedupeOptions {
  nearDuplicateThreshold?: number;
  containmentDuplicateThreshold?: number;
  shingleSize?: number;
  minShinglesForNearDuplicate?: number;
  maxPairs?: number;
}

export interface DedupeDocument {
  file: string;
  content: string;
  /** Optional normalized title; included in fingerprint matching. */
  title?: string;
}

interface PreparedDocument {
  file: string;
  fingerprint: string;
  shingles: Set<string>;
}

function prepare(doc: DedupeDocument, shingleSize: number): PreparedDocument {
  const combined = doc.title ? `${doc.title}\n${doc.content}` : doc.content;
  return {
    file: doc.file,
    fingerprint: textFingerprint(combined, { shingleSize }),
    shingles: contentShingles(combined, { shingleSize }),
  };
}

