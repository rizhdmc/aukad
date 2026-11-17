export type DuplicateKind = 'exact' | 'near' | 'containment';

export interface DuplicatePair {
  fileA: string;
  fileB: string;
  kind: DuplicateKind;
  score: number;
  sharedShingles: number;
  sizeA: number;
  sizeB: number;
  fingerprintA: string;
  fingerprintB: string;
  reason: string;
}

export interface DuplicateGroup {
  kind: DuplicateKind | 'mixed';
  files: string[];
  size: number;
  maxScore: number;
  pairs: DuplicatePair[];
}

export interface DedupeSummary {
  documentsCompared: number;
  exactPairs: number;
  nearPairs: number;
  containmentPairs: number;
  totalPairs: number;
  duplicateDocuments: number;
  groups: number;
  truncated: boolean;
}

export interface DedupeResult {
  pairs: DuplicatePair[];
  groups: DuplicateGroup[];
  summary: DedupeSummary;
}
