/**
 * Orchestrator — coordinates multiple agents on a shared task (PRD §10.7
 * Signature Capability, SRS §5.7 FR-ORC)
 *
 * Sequences specialized agents over a research session:
 *   1. Research Agent — gathers evidence and synthesizes findings (engine).
 *   2. Documentation Agent — records the investigation activity + assumptions.
 *   3. Personal Assistant — produces the executive summary + prioritization.
 *
 * Every agent exchange is recorded as a structured AgentTask (FR-ORC-01)
 * and every AI output gets an explanation payload (FR-XAI-01) via the
 * Explainability Engine. Conflicting findings are always surfaced, never
 * silently resolved (FR-ORC-02).
 */

import { db } from "@workspace/db";
import { researchSessions } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { runEngine, type EngineResult } from "../research-agent/engine";
import type { ResearchPlanType } from "../research-agent/types";
import {
  ensureAgentsForOrg,
  setAgentRuntime,
  enqueueTask,
  startTask,
  completeTask,
  failTask,
} from "./store";
import { recordExplanation } from "../explainability";
import { getAgentDefinition } from "./registry";
import { createNotification } from "../notifications/service";

export interface OrchestrateResearchInput {
  orgId: string;
  userId: string | null;
  companyId: string | null;
  companyName?: string | null;
  planType: ResearchPlanType;
  title: string;
  objective: string;
  query?: string | null;
  investigationId: string;
  onStatus?: (
    agents: unknown[],
    events: unknown[],
    progress: number,
  ) => Promise<void> | void;
}

/** Agents participating in a research run, in execution order. */
const RUN_AGENTS: Array<"research" | "documentation" | "personal_assistant"> = [
  "research",
  "documentation",
  "personal_assistant",
];

/**
 * Run a coordinated research investigation: Research → Documentation →
 * Personal Assistant, recording each agent's task and attaching explanation
 * payloads to every finding (FR-XAI-01). Returns the engine result.
 */
export async function orchestrateResearch(
  input: OrchestrateResearchInput,
): Promise<EngineResult> {
  const { orgId, investigationId } = input;

  await ensureAgentsForOrg(orgId);

  // ─── 1) Research Agent ───────────────────────────────────────────────────
  const researchDef = getAgentDefinition("research")!;
  const researchTask = await enqueueTask(orgId, {
    agentKey: "research",
    type: "research",
    input: { description: input.title },
    correlationId: investigationId,
    priority: 5,
  });

  await setAgentRuntime(orgId, "research", {
    status: "running",
    currentTask: input.title,
    progress: 0,
    correlationId: investigationId,
    cpuPct: 22,
    memoryMb: 240,
  });
  if (researchTask) await startTask(researchTask.id);

  const began = Date.now();
  let result: EngineResult;
  try {
    result = await runEngine({
      orgId,
      userId: input.userId,
      companyId: input.companyId,
      companyName: input.companyName ?? null,
      planType: input.planType,
      title: input.title,
      objective: input.objective,
      query: input.query ?? null,
      investigationId,
      onStatus: async (agents, events, progress) => {
        await db
          .update(researchSessions)
          .set({
            agents: agents as never,
            events: events as never,
            progress,
            elapsedSeconds: Math.max(1, Math.round((Date.now() - began) / 1000)),
            updatedAt: new Date(),
          })
          .where(eq(researchSessions.id, investigationId));
        if (input.onStatus) await input.onStatus(agents, events, progress);
        await setAgentRuntime(orgId, "research", {
          status: progress >= 100 ? "idle" : "running",
          currentTask: input.title,
          progress,
        });
      },
    });
  } catch (err) {
    if (researchTask) await failTask(researchTask.id, String(err));
    await setAgentRuntime(orgId, "research", {
      status: "error",
      currentTask: input.title,
      lastError: String(err),
    });
    await createNotification({
      orgId,
      type: "agent_failure",
      priority: "critical",
      title: "Research Agent task failed",
      body: `"${input.title}" errored: ${String(err).slice(0, 240)}`,
      suggestedAction: "Check the Agent Fleet logs and re-run the investigation.",
      entityType: "research_session",
      entityId: investigationId,
      link: "/agents",
    });
    throw err;
  }

  // Persist final session state (findings, evidence, confidence, summary …).
  const elapsedSeconds = Math.round((Date.now() - began) / 1000);
  const finalStatus = result.state.findings.length === 0 ? "no_findings" : "complete";
  await db
    .update(researchSessions)
    .set({
      status: finalStatus,
      progress: 100,
      elapsedSeconds,
      completedAt: new Date(),
      agents: result.state.agents as never,
      events: result.state.events as never,
      findings: result.state.findings as never,
      evidence: result.state.evidence as never,
      sources: result.state.sources as never,
      facts: result.state.facts as never,
      confidence: result.state.confidence as never,
      contradictions: result.state.contradictions as never,
      summary: result.state.summary,
      updatedAt: new Date(),
    })
    .where(eq(researchSessions.id, investigationId));
  if (researchTask) await completeTask(researchTask.id, { findings: result.state.findings.length });
  await setAgentRuntime(orgId, "research", {
    status: "idle",
    currentTask: null,
    progress: 100,
    correlationId: null,
    tasksCompletedDelta: 1,
  });

  // ─── Explainability Engine: attach a payload to every finding (FR-XAI-01) ─
  await explainFindings(input, result);

  // ─── 2) Documentation Agent ───────────────────────────────────────────────
  await runDocumentationAgent(input, result);

  // ─── 3) Personal Assistant ────────────────────────────────────────────────
  await runPersonalAssistant(input, result);

  return result;
}

/** Attach a persisted explanation payload to each synthesized finding. */
async function explainFindings(
  input: OrchestrateResearchInput,
  result: EngineResult,
): Promise<void> {
  const research = getAgentDefinition("research");
  const synthesis = getAgentDefinition("data_synthesis");
  const verification = getAgentDefinition("fact_verification");

  for (const finding of result.state.findings) {
    await recordExplanation({
      orgId: input.orgId,
      targetType: "research_finding",
      targetId: finding.id,
      title: finding.title,
      rationale: finding.detail,
      confidenceScore: finding.confidence / 100,
      confidenceDescription:
        "Confidence = evidence reliability × 0.6 + fact confidence × 0.4, minus contradiction penalty (SRS §9.9).",
      evidenceIds: finding.evidenceIds ?? [],
      agents: [
        ...(research ? [{ key: research.key, name: research.name, role: research.role }] : []),
        ...(synthesis ? [{ key: synthesis.key, name: synthesis.name, role: synthesis.role }] : []),
        ...(verification
          ? [{ key: verification.key, name: verification.name, role: verification.role }]
          : []),
      ],
    });
  }
}

/** Documentation Agent — record the investigation in organizational memory. */
async function runDocumentationAgent(
  input: OrchestrateResearchInput,
  result: EngineResult,
): Promise<void> {
  const { orgId, investigationId } = input;
  const task = await enqueueTask(orgId, {
    agentKey: "documentation",
    type: "documentation",
    input: {
      description: `Record investigation "${input.title}"`,
      assumptions: `Session ${investigationId} — ${result.state.findings.length} finding(s), ${result.state.contradictions.length} contradiction(s).`,
    },
    correlationId: investigationId,
    priority: 3,
    dependencies: ["research"],
  });

  await setAgentRuntime(orgId, "documentation", {
    status: "running",
    currentTask: `Recording investigation: ${input.title}`,
    progress: 0,
    correlationId: investigationId,
    cpuPct: 6,
    memoryMb: 60,
  });
  if (task) await startTask(task.id);

  // Document assumptions + unresolved questions into the session's events.
  const session = await db
    .select()
    .from(researchSessions)
    .where(and(eq(researchSessions.id, investigationId), eq(researchSessions.orgId, orgId)))
    .limit(1);
  if (session[0]) {
    const events = (session[0].events ?? []) as Array<{
      time: string;
      event: string;
      detail: string;
      type: string;
    }>;
    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const documented = [
      ...events,
      {
        time: now,
        event: "Documentation Agent",
        detail: `Recorded ${result.state.findings.length} finding(s) and ${result.state.contradictions.length} unresolved question(s) for traceability.`,
        type: "data",
      },
      {
        time: now,
        event: "Personal Assistant",
        detail: "Preparing executive summary…",
        type: "agent",
      },
    ];
    await db
      .update(researchSessions)
      .set({ events: documented as never, updatedAt: new Date() })
      .where(eq(researchSessions.id, investigationId));
  }

  if (task) await completeTask(task.id, { recorded: true });
  await setAgentRuntime(orgId, "documentation", {
    status: "idle",
    currentTask: null,
    progress: 100,
    correlationId: null,
    tasksCompletedDelta: 1,
  });
}

/** Personal Assistant — synthesize the executive summary + priorities. */
async function runPersonalAssistant(
  input: OrchestrateResearchInput,
  result: EngineResult,
): Promise<void> {
  const { orgId, investigationId } = input;
  const task = await enqueueTask(orgId, {
    agentKey: "personal_assistant",
    type: "summary",
    input: { description: `Executive summary for "${input.title}"` },
    correlationId: investigationId,
    priority: 4,
    dependencies: ["research", "documentation"],
  });

  await setAgentRuntime(orgId, "personal_assistant", {
    status: "running",
    currentTask: `Preparing executive summary: ${input.title}`,
    progress: 0,
    correlationId: investigationId,
    cpuPct: 4,
    memoryMb: 40,
  });
  if (task) await startTask(task.id);

  const summary = summarizeForExecutive(result);

  // Persist the executive summary onto the session.
  await db
    .update(researchSessions)
    .set({ summary, updatedAt: new Date() })
    .where(eq(researchSessions.id, investigationId));

  // Attach an explanation payload for the summary (FR-XAI-01).
  await recordExplanation({
    orgId,
    targetType: "research_summary",
    targetId: investigationId,
    title: `Executive summary — ${input.title}`,
    rationale: summary,
    confidenceScore: result.state.confidence.overall / 100,
    confidenceDescription: "Overall session confidence aggregated from evidence reliability, fact verification, source coverage, and consistency (SRS §9.9).",
    evidenceIds: result.state.findings.flatMap((f) => f.evidenceIds ?? []),
    agents: [
      {
        key: "personal_assistant",
        name: "Personal Assistant",
        role: "Executive summaries & cross-agent prioritization",
      },
    ],
  });

  if (task) await completeTask(task.id, { summary });
  await setAgentRuntime(orgId, "personal_assistant", {
    status: "idle",
    currentTask: null,
    progress: 100,
    correlationId: null,
    tasksCompletedDelta: 1,
  });
}

/** Build a prioritized executive summary from the engine result. */
function summarizeForExecutive(result: EngineResult): string {
  const findings = result.state.findings;
  const contradictions = result.state.contradictions;
  const high = findings.filter((f) => f.confidence >= 85);
  const medium = findings.filter((f) => f.confidence >= 65 && f.confidence < 85);

  if (findings.length === 0) {
    return "No high-confidence signals were surfaced in this investigation. Consider widening research scope or adding source data to the Knowledge Repository.";
  }

  const priorityLine =
    high.length > 0
      ? `${high.length} high-priority signal(s) recommended for review`
      : medium.length > 0
        ? `${medium.length} medium-priority signal(s) recommended for review`
        : "No strong signals; findings are low-confidence.";

  const conflictLine =
    contradictions.length > 0
      ? ` ${contradictions.length} conflict(s) surfaced for reviewer resolution — never silently resolved (FR-ORC-02).`
      : " No conflicts detected; findings are consistent.";

  return `Executive summary: ${priorityLine}.${conflictLine} Top signals: ${high
    .slice(0, 3)
    .map((f) => f.title)
    .join("; ") || "none above threshold"}.`;
}