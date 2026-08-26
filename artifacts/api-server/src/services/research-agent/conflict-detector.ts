/**
 * Pure conflict-detection functions extracted from engine.ts.
 *
 * Zero runtime dependencies — only type imports — so tests can import these
 * directly without triggering database initialisation side-effects.
 */

import type { ResearchFinding } from "./types";

/** Subset of EvidenceSeed fields consumed by the conflict detector. */
export interface EvidenceSeedSlice {
  id: string;
  providerName?: string | null;
  factLabel: string;
  category: string;
  factValue: string;
}

/**
 * Heuristic conflict test: numeric disagreement or non-trivial text difference.
 * Returns `true` when `a` and `b` describe substantively different values.
 */
export function valuesConflict(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const A = norm(a);
  const B = norm(b);
  if (A.toLowerCase() === B.toLowerCase()) return false;

  const numA = extractNumber(A);
  const numB = extractNumber(B);
  if (numA != null && numB != null && numB !== 0) {
    const ratio = Math.abs(numA - numB) / Math.max(Math.abs(numB), 1);
    if (ratio > 0.05) return true; // >5% numeric disagreement
  }

  // Text fallback: when neither value extracts to a number, flag a conflict
  // if the word-level overlap is low. This catches substantively different
  // values like "Austin, Texas, U.S." vs "Austin, Texas, United States" or
  // "New York" vs "Los Angeles" while tolerating minor formatting differences
  // like trailing punctuation or extra whitespace.
  if (numA === null && numB === null) {
    const wordSet = (s: string) =>
      new Set(
        s
          .toLowerCase()
          .replace(/[,.]/g, "")
          .split(/\s+/)
          .filter(Boolean),
      );
    const wordsA = wordSet(A);
    const wordsB = wordSet(B);
    const smaller = wordsA.size <= wordsB.size ? wordsA : wordsB;
    const larger = wordsA.size <= wordsB.size ? wordsB : wordsA;
    let overlap = 0;
    for (const w of smaller) {
      if (larger.has(w)) overlap++;
    }
    if (smaller.size > 0 && overlap / smaller.size < 0.7) return true;
  }

  return false;
}

export function extractNumber(s: string): number | null {
  const m = s.match(/\d[\d,]*(?:\.\d+)?/);
  if (!m) return null;
  return parseFloat(m[0].replace(/,/g, ""));
}

/**
 * Scan persisted findings for a cross-provider value disagreement.
 *
 * Returns the earlier EvidenceSeed that conflicts, or `null` if no conflict is
 * found.  A conflict requires:
 *   - different `providerName` on the two seeds
 *   - same `factLabel` and `category`
 *   - `valuesConflict` returns true for the two `factValue`s
 */
export function findCrossProviderConflict(
  persistedFindings: ResearchFinding[],
  pool: EvidenceSeedSlice[],
  seed: EvidenceSeedSlice,
): EvidenceSeedSlice | null {
  if (!seed.providerName) return null;
  for (const f of persistedFindings) {
    if (!f.evidenceIds || f.evidenceIds.length === 0) continue;
    const earlierSeed = pool.find((p) => p.id === f.evidenceIds[0]);
    if (!earlierSeed) continue;
    if (
      earlierSeed.providerName &&
      earlierSeed.providerName !== seed.providerName &&
      earlierSeed.factLabel === seed.factLabel &&
      earlierSeed.category === seed.category &&
      valuesConflict(seed.factValue, earlierSeed.factValue)
    ) {
      return earlierSeed;
    }
  }
  return null;
}
