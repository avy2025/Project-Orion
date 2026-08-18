/**
 * Research Agent — session orchestration (PRD §10.3, UC-01)
 *
 * Creates and runs persistent research sessions. A session is created
 * (status = queued/running) and the engine executes in the background,
 * progressively persisting status, progress, elapsed time, agent activities,
 * events, findings, evidence, confidence, and contradictions — all of which the
 * Research Center polls to render the live "Agent Status" experience.
 *
 * The durable source of truth for findings is the Knowledge Repository: each
 * finding is persisted (by the engine) as an Evidence + KnowledgeFact pair.
 * Approving a finding transitions that KnowledgeFact through the Phase 2
 * Knowledge Repository approval workflow (discovered → approved).
 */

import { eq, and, isNull, ne } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  researchSessions,
  knowledgeFacts,
  evidence,
  factEvidence,
  timelineEvents,
  relationshipEdges,
  auditLogs,
} from "@workspace/db/schema";
import type {
  ResearchPlanType,
  ResearchFinding,
} from "./types";
import { orchestrateResearch } from "../agents/orchestrator";
import { createNotification } from "../notifications/service";

export interface CreateSessionInput {
  orgId: string;
  userId: string | null;
  planType: ResearchPlanType;
  title: string;
  objective: string;
  query?: string | null;
  companyId?: string | null;
  companyName?: string | null;
}

/** Insert a session row (queued) and start the background research run. */
export async function createAndRun(
  input: CreateSessionInput,
): Promise<typeof researchSessions.$inferSelect> {
  const [session] = await db
    .insert(researchSessions)
    .values({
      orgId: input.orgId,
      userId: input.userId,
      companyId: input.companyId && input.companyId.trim() ? input.companyId : null,
      companyName: input.companyName ?? null,
      planType: input.planType,
      title: input.title,
      objective: input.objective,
      query: input.query ?? null,
      status: "queued",
      progress: 0,
      elapsedSeconds: 0,
      startedAt: null,
      completedAt: null,
      agents: [],
      events: [],
      findings: [],
      evidence: [],
      sources: [],
      facts: [],
      confidence: { overall: 0, breakdown: [] },
      contradictions: [],
      summary: null,
    })
    .returning();

  // Fire-and-forget the background orchestrated run (do not await — the UI polls status).
  runOrchestrated(session.id, input.orgId, input.userId).catch(async (err) => {
    console.error("Research session background run failed:", err);
    await db
      .update(researchSessions)
      .set({ status: "error", updatedAt: new Date() })
      .where(eq(researchSessions.id, session.id));
  });

  return session;
}

/** Fetch a session (used by the poll/get endpoint). */
export async function getSession(orgId: string, id: string) {
  const [session] = await db
    .select()
    .from(researchSessions)
    .where(and(eq(researchSessions.id, id), eq(researchSessions.orgId, orgId)))
    .limit(1);
  return session ?? null;
}

/** List past sessions for the Research History panel. */
export async function listSessions(orgId: string): Promise<typeof researchSessions.$inferSelect[]> {
  const rows = await db
    .select()
    .from(researchSessions)
    .where(and(eq(researchSessions.orgId, orgId), isNull(researchSessions.archivedAt)));
  return rows.sort(
    (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
  );
}

/** Approve a finding → approve its persisted KnowledgeFact (Phase 2 flow). */
export async function approveFinding(
  orgId: string,
  sessionId: string,
  findingId: string,
  actorId: string,
): Promise<ResearchFinding | null> {
  const session = await getSession(orgId, sessionId);
  if (!session) return null;

  const findings = (session.findings ?? []) as ResearchFinding[];
  const idx = findings.findIndex((f) => f.id === findingId);
  if (idx === -1) return null;
  const finding = findings[idx];

  if (!finding.factId) return finding;
  const factId = finding.factId;

  // Phase 2 Knowledge Repository approval workflow (FR-KR-03): discovered → approved.
  const [existing] = await db
    .select()
    .from(knowledgeFacts)
    .where(
      and(eq(knowledgeFacts.id, factId), eq(knowledgeFacts.orgId, orgId)),
    )
    .limit(1);

  if (existing && existing.reviewState !== "archived") {
    await db
      .update(knowledgeFacts)
      .set({
        reviewState: "approved",
        verificationStatus: "verified",
        confidenceScore: existing.confidenceScore ?? 0.85,
        modifiedBy: actorId,
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeFacts.id, factId), eq(knowledgeFacts.orgId, orgId)));

    // Side effects (FR-CI-01, FR-RC-03): publish to Timeline + Relationship Graph.
    await publishKnowledgeToTimelineAndGraph(orgId, existing, actorId);

    await db.insert(auditLogs).values({
      orgId,
      actorId,
      actorType: "user",
      action: "approve",
      resourceType: "knowledge_fact",
      resourceId: factId,
      summary: `Research approval: ${existing.label}`,
      previousState: existing,
    });

    // Notification Center (FR-NOT-01): an approved high-confidence buying
    // signal is exactly the kind of event the revenue team needs to see.
    if (isBuyingSignalCategory(existing.category)) {
      await createNotification({
        orgId,
        type: "buying_signal",
        priority: "high",
        title: `Buying signal confirmed: ${existing.label}`,
        body: `${existing.value} — approved at ${Math.round((existing.confidenceScore ?? 0) * 100)}% confidence.`,
        suggestedAction: "Engage this account with a targeted campaign.",
        entityType: "knowledge_fact",
        entityId: factId,
        link: existing.subjectId ? `/companies/${existing.subjectId}` : `/research`,
      });
    }
  }

  await db
    .update(researchSessions)
    .set({
      findings: findings.map((f) =>
        f.id === findingId ? { ...f, approved: true, rejected: false } : f,
      ),
      updatedAt: new Date(),
    })
    .where(and(eq(researchSessions.id, sessionId), eq(researchSessions.orgId, orgId)))
    .returning();

  return {
    ...finding,
    approved: true,
    rejected: false,
    factId,
  };
}

/** Reject a finding → archive its persisted KnowledgeFact (FR-KR-03 exception). */
export async function rejectFinding(
  orgId: string,
  sessionId: string,
  findingId: string,
): Promise<ResearchFinding | null> {
  const session = await getSession(orgId, sessionId);
  if (!session) return null;

  const findings = (session.findings ?? []) as ResearchFinding[];
  const idx = findings.findIndex((f) => f.id === findingId);
  if (idx === -1) return null;
  const finding = findings[idx];

  if (finding.factId) {
    await db
      .update(knowledgeFacts)
      .set({
        reviewState: "archived",
        archivedAt: new Date(),
        modifiedBy: null,
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeFacts.id, finding.factId), eq(knowledgeFacts.orgId, orgId)));

    await db.insert(auditLogs).values({
      orgId,
      actorId: "system",
      actorType: "system",
      action: "reject",
      resourceType: "knowledge_fact",
      resourceId: finding.factId,
      summary: `Research rejection: ${finding.title ?? "finding"} archived`,
    });
  }

  await db
    .update(researchSessions)
    .set({ updatedAt: new Date() })
    .where(and(eq(researchSessions.id, sessionId), eq(researchSessions.orgId, orgId)));

  return { ...finding, approved: false, rejected: true };
}

// ─── Knowledge → Timeline & Graph side effects (FR-CI-01, FR-RC-03) ─────────

/** Timeline event category governed by SRS §5.5. */
type TimelineCategory =
  | "corporate"
  | "leadership"
  | "workforce"
  | "technology"
  | "product"
  | "financial"
  | "sales_engagement"
  | "ai_detected";

/** Map a KnowledgeFact category to a governed Timeline event category (FR-OT-01). */
function timelineCategoryFor(kind: string): TimelineCategory {
  const k = kind.toLowerCase();
  if (k.includes("revenue") || k.includes("funding") || k.includes("valuation") || k.includes("ipo"))
    return "financial";
  if (k.includes("leadership") || k.includes("exec") || k.includes("ceo"))
    return "leadership";
  if (k.includes("hire") || k.includes("workforce") || k.includes("expansion"))
    return "workforce";
  if (k.includes("tech") || k.includes("adoption") || k.includes("infra"))
    return "technology";
  if (k.includes("product") || k.includes("launch")) return "product";
  if (k.includes("competitive") || k.includes("competit") || k.includes("acquir"))
    return "corporate";
  return "ai_detected";
}

/** Derives a RelationshipEdge type from the fact category (or null to skip). */
function relationshipTypeForCategory(kind: string): string | null {
  const k = kind.toLowerCase();
  if (k.includes("competit") || k.includes("competes")) return "competes_with";
  if (k.includes("partnership") || k.includes("partner")) return "partners_with";
  if (k.includes("invest") || k.includes("funding") || k.includes("valuation")) return "invested_in";
  if (k.includes("acquisition") || k.includes("acquire") || k.includes("merger")) return "acquired";
  return null;
}

/**
 * Publish an approved KnowledgeFact to the Organization Timeline (append-only
 * event) and — where the fact establishes a relational signal — to the
 * Relationship Graph as an edge. This is the end-to-end wiring that makes an
 * approved research finding immediately visible on /timeline and /graph.
 */
async function publishKnowledgeToTimelineAndGraph(
  orgId: string,
  fact: typeof knowledgeFacts.$inferSelect,
  actorId: string,
): Promise<void> {
  // Find the primary evidence backing this fact for provenance (FR-OT-01).
  const [link] = await db
    .select()
    .from(factEvidence)
    .where(and(eq(factEvidence.factId, fact.id)))
    .limit(1);
  const primaryEvidenceId = link ? link.evidenceId : null;

  // 1) Timeline event — append-only (FR-OT-01). Never overwrite prior entries.
  const [event] = await db
    .insert(timelineEvents)
    .values({
      orgId,
      subjectType: fact.subjectType,
      subjectId: fact.subjectId,
      category: timelineCategoryFor(fact.category),
      title: `Research finding: ${fact.label}`,
      description: fact.value,
      eventDate: new Date(),
      confidenceScore: fact.confidenceScore ?? 0.8,
      verificationStatus: "verified",
      primaryEvidenceId,
      discoveredBy: "research_agent",
    })
    .returning();

  // 2) Relationship edge — connect the subject to a peer entity when the fact
  //    describes a concrete relationship (competes_with / partners_with / etc.).
  const relType = relationshipTypeForCategory(fact.category);
  if (relType) {
    const [targetCompany] = await db
      .select()
      .from(knowledgeFacts)
      .where(
        and(
          eq(knowledgeFacts.orgId, orgId),
          eq(knowledgeFacts.reviewState, "approved"),
          eq(knowledgeFacts.subjectType, "company"),
          ne(knowledgeFacts.subjectId, fact.subjectId),
          isNull(knowledgeFacts.archivedAt),
        ),
      )
      .limit(1);
    const targetId = targetCompany?.subjectId ?? null;
    if (targetId) {
      const [existingEdge] = await db
        .select()
        .from(relationshipEdges)
        .where(
          and(
            eq(relationshipEdges.orgId, orgId),
            eq(relationshipEdges.sourceType, fact.subjectType),
            eq(relationshipEdges.sourceId, fact.subjectId),
            eq(relationshipEdges.targetType, "company"),
            eq(relationshipEdges.targetId, targetId),
            eq(relationshipEdges.relationshipType, relType as never),
          ),
        )
        .limit(1);
      if (!existingEdge) {
        await db.insert(relationshipEdges).values({
          orgId,
          sourceType: fact.subjectType,
          sourceId: fact.subjectId,
          targetType: "company",
          targetId,
          relationshipType: relType as never,
          label: fact.label,
          description: fact.value,
          strengthScore: (fact.confidenceScore ?? 0.8) * 100,
          confidenceScore: fact.confidenceScore ?? 0.8,
          verificationStatus: "verified",
          primaryEvidenceId,
        });
      }
    }
  }
}

// ─── Background runner ───────────────────────────────────────────────────────

/** Buying-signal fact categories (used for high-priority notifications). */
const BUYING_SIGNAL_TERMS = [
  "funding",
  "revenue",
  "financial",
  "valuation",
  "hiring",
  "workforce",
  "headcount",
  "leadership",
  "product",
  "launch",
  "technology",
];

function isBuyingSignalCategory(category: string): boolean {
  const k = category.toLowerCase();
  return BUYING_SIGNAL_TERMS.some((t) => k.includes(t));
}

/**
 * Run an investigation through the Multi-Agent Orchestrator (Research →
 * Documentation → Personal Assistant). Each agent's task is recorded in the
 * structured queue and every finding receives an explanation payload.
 */
async function runOrchestrated(
  sessionId: string,
  orgId: string,
  userId: string | null,
): Promise<void> {
  const [session] = await db
    .select()
    .from(researchSessions)
    .where(eq(researchSessions.id, sessionId))
    .limit(1);
  if (!session) return;

  await db
    .update(researchSessions)
    .set({ status: "running", startedAt: new Date(), elapsedSeconds: 0 })
    .where(eq(researchSessions.id, sessionId));

  await orchestrateResearch({
    orgId,
    userId,
    companyId: session.companyId,
    companyName: session.companyName,
    planType: (session.planType as ResearchPlanType) ?? "custom",
    title: session.title,
    objective: session.objective,
    query: session.query,
    investigationId: sessionId,
  });
}