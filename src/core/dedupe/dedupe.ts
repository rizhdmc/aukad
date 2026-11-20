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

function connectedComponents(pairs: DuplicatePair[]): DuplicateGroup[] {
  const adjacency = new Map<string, Map<string, DuplicatePair>>();
  for (const pair of pairs) {
    if (!adjacency.has(pair.fileA)) adjacency.set(pair.fileA, new Map());
    if (!adjacency.has(pair.fileB)) adjacency.set(pair.fileB, new Map());
    adjacency.get(pair.fileA)!.set(pair.fileB, pair);
    adjacency.get(pair.fileB)!.set(pair.fileA, pair);
  }
  const visited = new Set<string>();
  const groups: DuplicateGroup[] = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const queue = [start];
    const members: string[] = [];
    const groupPairs: DuplicatePair[] = [];
    const seenPairs = new Set<string>();
    visited.add(start);
    while (queue.length > 0) {
      const current = queue.shift()!;
      members.push(current);
      for (const [neighbor, pair] of adjacency.get(current) ?? []) {
        const key = [current, neighbor].sort().join('\u0000');
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          groupPairs.push(pair);
        }
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push(neighbor);
        }
      }
    }
    const kinds = new Set<DuplicateKind>(groupPairs.map((pair) => pair.kind));
    groups.push({
      kind: kinds.size === 1 ? Array.from(kinds)[0] : 'mixed',
      files: members.sort(),
      size: members.length,
      maxScore: roundScore(Math.max(...groupPairs.map((pair) => pair.score))),
      pairs: groupPairs.sort((a, b) => b.score - a.score || a.fileA.localeCompare(b.fileA)),
    });
  }
  return groups.sort((a, b) => b.size - a.size || b.maxScore - a.maxScore);
}

/**
 * Detect exact, near, and containment duplicates using normalized text fingerprints
 * and inverted-index-accelerated shingle Jaccard/containment similarity.
 */
export function findDuplicates(documents: DedupeDocument[], options: DedupeOptions = {}): DedupeResult {
  const nearThreshold = options.nearDuplicateThreshold ?? 0.85;
  const containmentThreshold = options.containmentDuplicateThreshold ?? 0.94;
  const shingleSize = Math.max(1, options.shingleSize ?? 3);
  const minShingles = Math.max(1, options.minShinglesForNearDuplicate ?? 8);
  const maxPairs = Math.max(1, options.maxPairs ?? 2000);

  const prepared = documents.map((doc) => prepare(doc, shingleSize));
  const byFingerprint = new Map<string, string[]>();
  for (const doc of prepared) {
    const list = byFingerprint.get(doc.fingerprint) ?? [];
    list.push(doc.file);
    byFingerprint.set(doc.fingerprint, list);
  }
  const pairs: DuplicatePair[] = [];
  const seen = new Set<string>();
  const addPair = (a: PreparedDocument, b: PreparedDocument, kind: DuplicateKind, score: number, shared: number, reason: string) => {
    const key = [a.file, b.file].sort().join('\u0000');
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push({
      fileA: a.file,
      fileB: b.file,
      kind,
      score: roundScore(score),
      sharedShingles: shared,
      sizeA: a.shingles.size,
      sizeB: b.shingles.size,
      fingerprintA: a.fingerprint,
      fingerprintB: b.fingerprint,
      reason,
    });
  };

  for (const files of byFingerprint.values()) {
    for (let i = 0; i < files.length; i++) {
      for (let j = i + 1; j < files.length; j++) {
        const a = prepared.find((doc) => doc.file === files[i])!;
        const b = prepared.find((doc) => doc.file === files[j])!;
        addPair(a, b, 'exact', 1, Math.min(a.shingles.size, b.shingles.size), 'Identical normalized content fingerprint');
      }
    }
  }

  // Inverted index: only compare documents sharing at least one shingle.
  const inverted = new Map<string, number[]>();
  prepared.forEach((doc, index) => {
    for (const shingle of doc.shingles) {
      const list = inverted.get(shingle) ?? [];
      list.push(index);
      inverted.set(shingle, list);
    }
  });
  const candidateCounts = new Map<string, number>();
  for (const indexes of inverted.values()) {
    if (indexes.length < 2 || indexes.length > 400) continue;
    for (let i = 0; i < indexes.length; i++) {
      for (let j = i + 1; j < indexes.length; j++) {
        const key = `${indexes[i]}:${indexes[j]}`;
        candidateCounts.set(key, (candidateCounts.get(key) ?? 0) + 1);
      }
    }
  }

  let truncated = false;
  for (const [key, shared] of candidateCounts) {
    if (pairs.length >= maxPairs) {
      truncated = true;
      break;
    }
    const [i, j] = key.split(':').map(Number);
    const a = prepared[i];
    const b = prepared[j];
    if (seen.has([a.file, b.file].sort().join('\u0000'))) continue;
    if (shared < minShingles) continue;
    const similarity = compareShingles(a.shingles, b.shingles);
    if (similarity.jaccard >= nearThreshold) {
      addPair(a, b, 'near', similarity.jaccard, similarity.shared, 'High shingle Jaccard similarity');
    } else if (similarity.containment >= containmentThreshold) {
      addPair(a, b, 'containment', similarity.containment, similarity.shared, 'One document is largely contained in the other');
    }
  }

  pairs.sort((a, b) => b.score - a.score || a.fileA.localeCompare(b.fileA) || a.fileB.localeCompare(b.fileB));
  const groups = connectedComponents(pairs);
  const duplicateDocuments = new Set<string>();
  for (const pair of pairs) {
    duplicateDocuments.add(pair.fileA);
    duplicateDocuments.add(pair.fileB);
  }
  return {
    pairs,
    groups,
    summary: {
      documentsCompared: prepared.length,
      exactPairs: pairs.filter((pair) => pair.kind === 'exact').length,
      nearPairs: pairs.filter((pair) => pair.kind === 'near').length,
      containmentPairs: pairs.filter((pair) => pair.kind === 'containment').length,
      totalPairs: pairs.length,
      duplicateDocuments: duplicateDocuments.size,
      groups: groups.length,
      truncated,
    },
  };
}

/** Stable per-document hash for change tracking in reports. */
export function documentHash(content: string): string {
  return stableHash(content);
}
