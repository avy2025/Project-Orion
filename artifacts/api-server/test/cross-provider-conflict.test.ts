/**
 * Integration tests for findCrossProviderConflict from conflict-detector.ts.
 *
 * Imports the REAL function — no copy-paste logic.
 * Also simulates the Phase 2 loop to verify the wiring end-to-end.
 *
 * Run:  npx tsx --test test/cross-provider-conflict.test.ts
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  findCrossProviderConflict,
  type EvidenceSeedSlice,
} from "../src/services/research-agent/conflict-detector";
import type { ResearchFinding } from "../src/services/research-agent/types";

// ── helpers ────────────────────────────────────────────────────────────────

function makeSeed(
  overrides: Partial<EvidenceSeedSlice> & { id: string; factLabel: string; category: string; factValue: string },
): EvidenceSeedSlice {
  return {
    providerName: "wikipedia",
    ...overrides,
  };
}

function makeFinding(id: string, evidenceIds: string[]): ResearchFinding {
  return {
    id,
    title: "",
    detail: "",
    confidence: 50,
    tag: "",
    tagColor: "",
    evidenceIds,
  };
}

// ── findCrossProviderConflict tests ────────────────────────────────────────

test("detects Wikipedia/Apollo employee discrepancy (numeric)", () => {
  const pool: EvidenceSeedSlice[] = [
    makeSeed({ id: "web-wikipedia-0", providerName: "wikipedia", factLabel: "Employees", category: "hiring", factValue: "140,000" }),
    makeSeed({ id: "web-apollo-0",   providerName: "apollo",    factLabel: "Employees", category: "hiring", factValue: "130,000" }),
  ];
  const findings = [makeFinding("f1", ["web-wikipedia-0"])];
  const result = findCrossProviderConflict(findings, pool, pool[1]);
  assert.notEqual(result, null, "should detect conflict");
  assert.equal(result!.providerName, "wikipedia");
  assert.equal(result!.factValue, "140,000");
});

test("detects HQ text difference U.S. vs United States", () => {
  const pool: EvidenceSeedSlice[] = [
    makeSeed({ id: "web-wikipedia-0", providerName: "wikipedia", factLabel: "Headquarters", category: "expansion", factValue: "Austin, Texas, U.S." }),
    makeSeed({ id: "web-apollo-0",   providerName: "apollo",    factLabel: "Headquarters", category: "expansion", factValue: "Austin, Texas, United States" }),
  ];
  const findings = [makeFinding("f1", ["web-wikipedia-0"])];
  const result = findCrossProviderConflict(findings, pool, pool[1]);
  assert.notEqual(result, null, "should detect HQ text conflict");
});

test("same provider -> no cross-provider conflict", () => {
  const pool: EvidenceSeedSlice[] = [
    makeSeed({ id: "web-wikipedia-0", providerName: "wikipedia", factLabel: "Employees", category: "hiring", factValue: "140,000" }),
    makeSeed({ id: "web-wikipedia-1", providerName: "wikipedia", factLabel: "Employees", category: "hiring", factValue: "140,000" }),
  ];
  const findings = [makeFinding("f1", ["web-wikipedia-0"])];
  assert.equal(findCrossProviderConflict(findings, pool, pool[1]), null);
});

test("different provider but different category -> no conflict", () => {
  const pool: EvidenceSeedSlice[] = [
    makeSeed({ id: "web-wikipedia-0", providerName: "wikipedia", factLabel: "Founded", category: "expansion", factValue: "2003" }),
    makeSeed({ id: "web-apollo-0",   providerName: "apollo",    factLabel: "Founded", category: "financial", factValue: "2005" }),
  ];
  const findings = [makeFinding("f1", ["web-wikipedia-0"])];
  assert.equal(findCrossProviderConflict(findings, pool, pool[1]), null);
});

test("seed without providerName -> null (skip)", () => {
  const pool: EvidenceSeedSlice[] = [
    makeSeed({ id: "local-0", providerName: null, factLabel: "Employees", category: "hiring", factValue: "140,000" }),
    makeSeed({ id: "local-1", providerName: null, factLabel: "Employees", category: "hiring", factValue: "130,000" }),
  ];
  const findings = [makeFinding("f1", ["local-0"])];
  assert.equal(findCrossProviderConflict(findings, pool, pool[1]), null);
});

// ── Full Phase 2 loop simulation (end-to-end wiring) ──────────────────────

test("Phase 2 loop: two seeds from different providers produce one contradiction", () => {
  const pool: EvidenceSeedSlice[] = [
    makeSeed({ id: "web-wikipedia-0", providerName: "wikipedia", factLabel: "Employees", category: "hiring", factValue: "140,000" }),
    makeSeed({ id: "web-apollo-0",   providerName: "apollo",    factLabel: "Employees", category: "hiring", factValue: "130,000" }),
  ];

  const findings: ResearchFinding[] = [];
  const contradictions: Array<{ category: string; label: string; candidateValue: string; existingValue: string; existingFactId: string | null }> = [];

  for (const s of pool) {
    const crossConflict = findCrossProviderConflict(findings, pool, s);
    const f: ResearchFinding = {
      id: `finding-${s.id}`,
      title: s.factLabel,
      detail: "",
      confidence: 50,
      tag: "",
      tagColor: "",
      evidenceIds: [s.id],
      contradiction: null,
    };
    if (crossConflict) {
      f.contradiction = {
        title: `Cross-provider disagreement for ${s.category}`,
        detail: `"${s.factValue}" from ${s.providerName} disagrees with "${crossConflict.factValue}" from ${crossConflict.providerName}.`,
      };
      contradictions.push({
        title: `Cross-provider disagreement for ${s.category}`,
        category: s.category,
        label: s.factLabel,
        candidateValue: s.factValue,
        existingValue: crossConflict.factValue,
        existingFactId: null,
      });
    }
    findings.push(f);
  }

  assert.equal(findings.length, 2);
  assert.equal(contradictions.length, 1, "should produce exactly 1 contradiction");
  assert.equal(contradictions[0].category, "hiring");
  assert.equal(contradictions[0].candidateValue, "130,000");
  assert.equal(contradictions[0].existingValue, "140,000");
  assert.equal(contradictions[0].existingFactId, null);
  assert.match(contradictions[0].title, /Cross-provider/);
});
