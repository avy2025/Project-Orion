/**
 * Unit tests for shouldTriggerGeminiSynthesis from gemini-synthesis.ts.
 *
 * Pure predicate — no DB, no API calls.  Mirrors the style of
 * conflict-detector.test.ts (node:test + node:assert/strict).
 *
 * Run:  npx tsx --test test/gemini-synthesis-trigger.test.ts
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  shouldTriggerGeminiSynthesis,
  type GeminiSynthesisTriggerInput,
  type GeminiSynthesisTriggerResult,
} from "../src/services/research-agent/gemini-synthesis";
import type { ContradictionView } from "../src/services/research-agent/types";

// ── helpers ────────────────────────────────────────────────────────────────

function makeContradiction(overrides: Partial<ContradictionView> = {}): ContradictionView {
  return {
    title: "Cross-provider disagreement for hiring",
    detail: 'apollo suggests "130,000", while wikipedia reports "140,000".',
    category: "hiring",
    label: "Employees",
    candidateValue: "130,000",
    existingValue: "140,000",
    existingFactId: null,
    factId: "fact-abc",
    ...overrides,
  };
}

function baseInput(overrides: Partial<GeminiSynthesisTriggerInput> = {}): GeminiSynthesisTriggerInput {
  return {
    contradictions: [],
    providerCount: 3,
    requestedSynthesis: false,
    apolloReturnedEmpty: false,
    wikipediaThin: false,
    ...overrides,
  };
}

function assertTrigger(result: GeminiSynthesisTriggerResult, expected: boolean, label: string) {
  assert.equal(result.shouldTrigger, expected, `${label}: shouldTrigger should be ${expected}`);
  assert.ok(typeof result.reason === "string" && result.reason.length > 0, `${label}: reason must be a non-empty string`);
}

// ── Condition 1: unresolved contradiction ──────────────────────────────────

test("triggers on a single unresolved contradiction", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({ contradictions: [makeContradiction()] }),
  );
  assertTrigger(result, true, "single contradiction");
  assert.match(result.reason, /Unresolved contradiction/);
});

test("triggers on multiple unresolved contradictions", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      contradictions: [
        makeContradiction({ category: "hiring" }),
        makeContradiction({ category: "funding", label: "Total Funding" }),
      ],
    }),
  );
  assertTrigger(result, true, "multiple contradictions");
  assert.match(result.reason, /2/);
});

test("does not trigger when contradictions array is empty", () => {
  const result = shouldTriggerGeminiSynthesis(baseInput());
  assertTrigger(result, false, "no contradictions");
});

// ── Condition 2: explicit synthesis request ────────────────────────────────

test("triggers when requestedSynthesis is true", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({ requestedSynthesis: true }),
  );
  assertTrigger(result, true, "explicit synthesis");
  assert.match(result.reason, /explicitly requested/);
});

test("does not trigger when requestedSynthesis is false", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({ requestedSynthesis: false }),
  );
  assertTrigger(result, false, "not requested");
});

// ── Condition 3: thin provider coverage ────────────────────────────────────

test("triggers when Apollo empty + Wikipedia thin + providerCount ≤ 1", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      apolloReturnedEmpty: true,
      wikipediaThin: true,
      providerCount: 1,
    }),
  );
  assertTrigger(result, true, "thin coverage (1 provider)");
  assert.match(result.reason, /Thin provider coverage/);
});

test("triggers when Apollo empty + Wikipedia thin + providerCount 0", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      apolloReturnedEmpty: true,
      wikipediaThin: true,
      providerCount: 0,
    }),
  );
  assertTrigger(result, true, "thin coverage (0 providers)");
});

test("does NOT trigger when Apollo empty + Wikipedia thin but providerCount > 1", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      apolloReturnedEmpty: true,
      wikipediaThin: true,
      providerCount: 2,
    }),
  );
  assertTrigger(result, false, "coverage not thin enough with 2 providers");
});

test("does NOT trigger when only Apollo is empty but Wikipedia has data", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      apolloReturnedEmpty: true,
      wikipediaThin: false,
      providerCount: 1,
    }),
  );
  assertTrigger(result, false, "Wikipedia has data");
});

test("does NOT trigger when only Wikipedia is thin but Apollo returned data", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      apolloReturnedEmpty: false,
      wikipediaThin: true,
      providerCount: 1,
    }),
  );
  assertTrigger(result, false, "Apollo has data");
});

// ── Priority: contradictions override everything ───────────────────────────

test("contradiction triggers even when coverage is thick", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      contradictions: [makeContradiction()],
      providerCount: 5,
      apolloReturnedEmpty: false,
      wikipediaThin: false,
    }),
  );
  assertTrigger(result, true, "contradiction wins over thick coverage");
});

// ── No conditions met ──────────────────────────────────────────────────────

test("returns false with clear reason when no conditions are met", () => {
  const result = shouldTriggerGeminiSynthesis(baseInput());
  assertTrigger(result, false, "nothing triggers");
  assert.match(result.reason, /sufficient provider coverage/);
});

// ── Edge: requestedSynthesis overrides thin-coverage gating ────────────────

test("requestedSynthesis is independent of provider coverage", () => {
  const result = shouldTriggerGeminiSynthesis(
    baseInput({
      requestedSynthesis: true,
      apolloReturnedEmpty: false,
      wikipediaThin: false,
      providerCount: 10,
    }),
  );
  assertTrigger(result, true, "explicit request always wins");
});
