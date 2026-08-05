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

import { eq, and, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  researchSessions,
  knowledgeFacts,
  auditLogs,
} from "@workspace/db/schema";
import { runEngine, type EngineResult } from "./engine";
import type {
  ResearchPlanType,
  AgentActivity,
  SessionEvent,
  ResearchFinding,
} from "./types";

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
      companyId: input.companyId ?? null,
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

  // Fire-and-forget the background run (do not await — the UI polls status).
  runSession(session.id, input.orgId, input.userId).catch(async (err) => {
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
  }

  await db
    .update(researchSessions)
    .set({ updatedAt: new Date() })
    .where(and(eq(researchSessions.id, sessionId), eq(researchSessions.orgId, orgId)));

  return { ...finding, approved: false, rejected: true };
}

// ─── Background runner ───────────────────────────────────────────────────────

async function runSession(sessionId: string, orgId: string, userId: string | null) {
  const [session] = await db
    .select()
    .from(researchSessions)
    .where(eq(researchSessions.id, sessionId))
    .limit(1);
  if (!session) return;

  const began = Date.now();
  const startedAt = new Date();

  await db
    .update(researchSessions)
    .set({ status: "running", startedAt, elapsedSeconds: 0 })
    .where(eq(researchSessions.id, sessionId));

  let lastWrite = 0;

  const onStatus = async (
    agents: AgentActivity[],
    events: SessionEvent[],
    progress: number,
  ) => {
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - began) / 1000));
    // Throttle writes so polling sees meaningful intermediate states.
    if (Date.now() - lastWrite < 250 && progress < 100) return;
    lastWrite = Date.now();
    await db
      .update(researchSessions)
      .set({ agents, events, progress, elapsedSeconds, updatedAt: new Date() })
      .where(eq(researchSessions.id, sessionId));
  };

  let result: EngineResult;
  try {
    result = await runEngine({
      orgId,
      userId,
      companyId: session.companyId,
      planType: (session.planType as ResearchPlanType) ?? "custom",
      title: session.title,
      objective: session.objective,
      query: session.query,
      investigationId: sessionId,
      onStatus,
    });
  } catch (err) {
    console.error("Research engine failed:", err);
    await db
      .update(researchSessions)
      .set({ status: "error", updatedAt: new Date() })
      .where(eq(researchSessions.id, sessionId));
    return;
  }

  const elapsedSeconds = Math.round((Date.now() - began) / 1000);
  const finalStatus =
    result.state.findings.length === 0
      ? "no_findings"
      : (session.status as string) || "complete";

  await db
    .update(researchSessions)
    .set({
      status:
        finalStatus === "no_findings" ? "no_findings" : "complete",
      progress: 100,
      elapsedSeconds,
      completedAt: new Date(),
      agents: result.state.agents,
      events: result.state.events,
      findings: result.state.findings,
      evidence: result.state.evidence,
      sources: result.state.sources,
      facts: result.state.facts,
      confidence: result.state.confidence as never,
      contradictions: result.state.contradictions,
      summary: result.state.summary,
      updatedAt: new Date(),
    })
    .where(eq(researchSessions.id, sessionId));
}