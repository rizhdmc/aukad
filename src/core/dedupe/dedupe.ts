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
