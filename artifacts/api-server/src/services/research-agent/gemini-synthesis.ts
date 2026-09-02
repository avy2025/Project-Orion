/**
 * Gemini Synthesis Trigger — selectively fires Gemini to resolve contradictions
 * and produce persisted evidence (not the ephemeral LLM enrichment that existed
 * before this phase).
 *
 * Trigger conditions (decided, do not redesign):
 *   1. The session has a contradiction on a knowledge_facts row whose
 *      reviewState is still "discovered" (not yet resolved by human review).
 *   2. OR the request explicitly asks for synthesis/summary.
 *   3. OR provider coverage is thin — neither Apollo nor Wikipedia returned
 *      usable data for the primary entity.
 *
 * The function returns a boolean + reason string so callers can log exactly
 * why Gemini did or didn't fire for any given session.
 */

import type { ContradictionView } from "./types";

export interface GeminiSynthesisTriggerInput {
  contradictions: ContradictionView[];
  /** Number of distinct providers that contributed evidence seeds. */
  providerCount: number;
  /** True when the caller explicitly requested synthesis/summary. */
  requestedSynthesis: boolean;
  /** True when Apollo returned no org match via either domain path. */
  apolloReturnedEmpty: boolean;
  /** True when Wikipedia's infobox had no usable structured data. */
  wikipediaThin: boolean;
}

export interface GeminiSynthesisTriggerResult {
  shouldTrigger: boolean;
  reason: string;
}

/**
 * Decide whether Gemini synthesis should fire for this session.
 *
 * Short-circuits before any API call — pure predicate, no side effects.
 * Returns `{ shouldTrigger, reason }` so the engine can log the decision.
 */
export function shouldTriggerGeminiSynthesis(
  input: GeminiSynthesisTriggerInput,
): GeminiSynthesisTriggerResult {
  // ── Condition 1: unresolved contradiction ─────────────────────────────
  // A contradiction is unresolved when its linked factId still has
  // reviewState "discovered" (the default after persistFinding).
  // We don't have the DB here — the engine resolves the DB check and
  // passes the filtered list. If the caller already filtered to only
  // unresolved contradictions, any non-empty array means we should fire.
  if (input.contradictions.length > 0) {
    return {
      shouldTrigger: true,
      reason: `Unresolved contradiction(s) detected (${input.contradictions.length}): Gemini synthesis requested to reconcile conflicting evidence.`,
    };
  }

  // ── Condition 2: explicit synthesis request ───────────────────────────
  if (input.requestedSynthesis) {
    return {
      shouldTrigger: true,
      reason: "Caller explicitly requested synthesis/summary.",
    };
  }

  // ── Condition 3: thin provider coverage ───────────────────────────────
  // Thin = neither Apollo nor Wikipedia returned usable structured data
  // AND the provider count is low (≤ 1 — only one source contributed).
  if (input.apolloReturnedEmpty && input.wikipediaThin && input.providerCount <= 1) {
    return {
      shouldTrigger: true,
      reason:
        "Thin provider coverage: Apollo returned no org match and Wikipedia's infobox had no usable data. Gemini synthesis requested to fill gaps.",
    };
  }

  // ── No trigger ────────────────────────────────────────────────────────
  return {
    shouldTrigger: false,
    reason: "No unresolved contradictions, no explicit synthesis request, and sufficient provider coverage.",
  };
}
