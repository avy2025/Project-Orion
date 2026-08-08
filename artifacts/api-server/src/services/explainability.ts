/**
 * Explainability Engine — reusable explanation payload service (FR-XAI-01)
 *
 * Every AI-generated recommendation, insight, prediction, or action must
 * carry an explanation payload: contributing evidence IDs, a confidence
 * score + how it was computed, and the contributing agent(s) (SRS §5.10,
 * UC-04). The business rule — "no recommendation without an explanation
 * payload is ever surfaced" — is enforced by the orchestration layer, which
 * persists an Explanation row at generation time.
 *
 * This module owns the payload shape and records/resolves explanations for
 * any target object, so every page can share one "Why?" story.
 */

import { eq, and, isNull, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import { explanations, evidence, factEvidence } from "@workspace/db/schema";
import { getAgentDefinition } from "./agents/registry";

// ─── Payload shape ───────────────────────────────────────────────────────────

export interface ExplainingAgent {
  key: string;
  name: string;
  role: string;
}

/** The reusable explanation payload attached to any AI-generated object. */
export interface ExplanationPayload {
  targetType: string;
  targetId: string;
  title: string;
  rationale: string;
  confidence: { score: number; description: string };
  evidence: Array<{
    id: string;
    sourceName: string | null;
    content: string | null;
  }>;
  agents: ExplainingAgent[];
  generatedAt: string;
}

interface RecordExplanationInput {
  orgId: string;
  targetType: string;
  targetId: string;
  title: string;
  rationale: string;
  confidenceScore: number; // 0–1
  confidenceDescription: string;
  evidenceIds: string[];
  agents: ExplainingAgent[];
  alternatives?: Array<{ title: string; rationale: string }>;
}

/**
 * Persist (upsert) an explanation payload at generation time (FR-XAI-01).
 * Call right after an agent produces a recommendation/signal/score.
 */
export async function recordExplanation(
  input: RecordExplanationInput,
): Promise<boolean> {
  await db
    .insert(explanations)
    .values({
      orgId: input.orgId,
      targetType: input.targetType,
      targetId: input.targetId,
      title: input.title,
      rationale: input.rationale,
      confidenceScore: input.confidenceScore,
      confidenceDescription: input.confidenceDescription,
      evidenceIds: input.evidenceIds,
      agents: input.agents,
      alternatives: input.alternatives,
    })
    .onConflictDoUpdate({
      target: [explanations.orgId, explanations.targetType, explanations.targetId],
      set: {
        title: input.title,
        rationale: input.rationale,
        confidenceScore: input.confidenceScore,
        confidenceDescription: input.confidenceDescription,
        evidenceIds: input.evidenceIds,
        agents: input.agents,
        alternatives: input.alternatives,
        updatedAt: new Date(),
      },
    });
  return true;
}

/**
 * Resolve the "Why?" payload for any AI-generated object. Prefers the
 * persisted generation-time payload; falls back to a deterministic
 * reconstruction from the Knowledge Repository so nothing is surfaced
 * without an explanation (FR-XAI-01).
 */
export async function getExplanation(
  orgId: string,
  targetType: string,
  targetId: string,
): Promise<ExplanationPayload | null> {
  const [stored] = await db
    .select()
    .from(explanations)
    .where(
      and(
        eq(explanations.orgId, orgId),
        eq(explanations.targetType, targetType),
        eq(explanations.targetId, targetId),
        isNull(explanations.archivedAt),
      ),
    )
    .limit(1);

  if (stored) {
    return {
      targetType: stored.targetType,
      targetId: stored.targetId,
      title: stored.title,
      rationale: stored.rationale,
      confidence: {
        score: stored.confidenceScore ?? 0,
        description: stored.confidenceDescription ?? "N/A",
      },
      evidence: stored.evidenceIds
        ? await resolveEvidence(orgId, stored.evidenceIds as string[])
        : [],
      agents: (stored.agents ?? []) as ExplainingAgent[],
      generatedAt: stored.createdAt.toISOString(),
    };
  }

  // Fallback: for knowledge_fact targets, rebuild from the fact + evidence.
  if (targetType === "knowledge_fact") {
    return resolveKnowledgeFactExplanation(orgId, targetId);
  }

  return null;
}

/** Load evidence rows for a set of evidence ids (used by the Why panel). */
async function resolveEvidence(
  orgId: string,
  evidenceIds: string[],
): Promise<ExplanationPayload["evidence"]> {
  if (evidenceIds.length === 0) return [];
  const rows = await db
    .select()
    .from(evidence)
    .where(
      and(
        eq(evidence.orgId, orgId),
        isNull(evidence.archivedAt),
        inArray(evidence.id, evidenceIds),
      ),
    );
  const byId = new Map(rows.map((e) => [e.id, e]));
  return evidenceIds
    .map((id) => byId.get(id))
    .filter((e): e is NonNullable<typeof e> => Boolean(e))
    .map((e) => ({
      id: e.id,
      sourceName: e.sourceName,
      content: e.content ?? null,
    }));
}

/** Build an explanation for a knowledge fact directly from the repository. */
async function resolveKnowledgeFactExplanation(
  orgId: string,
  factId: string,
): Promise<ExplanationPayload | null> {
  const links = await db
    .select()
    .from(factEvidence)
    .where(eq(factEvidence.factId, factId));
  const evidenceIds = links.map((l) => l.evidenceId);
  const evidenceRows = await resolveEvidence(orgId, evidenceIds);

  const research = getAgentDefinition("research");
  const verification = getAgentDefinition("fact_verification");
  const agents: ExplainingAgent[] = [];
  if (research) agents.push({ key: research.key, name: research.name, role: research.role });
  if (verification) agents.push({ key: verification.key, name: verification.name, role: verification.role });

  return {
    targetType: "knowledge_fact",
    targetId: factId,
    title: "Knowledge Repository fact",
    rationale:
      evidenceRows.length > 0
        ? `Synthesized from ${evidenceRows.length} evidence record(s); cross-checked by the Fact Verification Agent.`
        : "No direct evidence link was recorded for this fact.",
    confidence: { score: 0.7, description: "Fact Verification Agent default confidence" },
    evidence: evidenceRows,
    agents,
    generatedAt: new Date().toISOString(),
  };
}