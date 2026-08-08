/**
 * Agent Store — persistence helpers for the orchestration layer
 *
 * Ensures the registered agents exist for an org, updates agent status/runtime
 * metrics (what the Agent Fleet UI polls), and manages the structured
 * AgentTask queue (FR-ORC-01).
 */

import { eq, and, isNull, desc, asc, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { agents, agentTasks } from "@workspace/db/schema";
import { AGENT_DEFINITIONS } from "./registry";
import type {
  AgentKey,
  AgentStatus,
  AgentRuntime,
  AgentTaskMeta,
  AgentView,
  AgentTaskView,
} from "./types";

const now = () => new Date();

/** Ensure the built-in agent rows exist for an org (idempotent upsert). */
export async function ensureAgentsForOrg(orgId: string): Promise<void> {
  for (const def of AGENT_DEFINITIONS) {
    const [existing] = await db
      .select()
      .from(agents)
      .where(and(eq(agents.orgId, orgId), eq(agents.key, def.key)))
      .limit(1);
    if (!existing) {
      await db.insert(agents).values({
        orgId,
        key: def.key,
        name: def.name,
        role: def.role,
        description: def.description,
        sources: def.sources,
        scope: def.scope,
        version: def.version,
        status: "idle",
        progress: 0,
        cpuPct: 0,
        memoryMb: 0,
        tasksCompleted: 0,
        accuracy: 85,
        tasksPerHour: 0,
        uptime: 100,
      });
    }
  }
}

/** Get the persisted agent row by key for an org. */
export async function getAgentByKey(
  orgId: string,
  key: AgentKey,
): Promise<typeof agents.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.orgId, orgId), eq(agents.key, key), isNull(agents.archivedAt)))
    .limit(1);
  return row ?? null;
}

/**
 * Update an agent's live status + runtime metrics.
 * `tasksCompletedDelta` increments the lifetime task count; `tasksCompleted`
 * sets it absolutely.
 */
export async function setAgentRuntime(
  orgId: string,
  key: AgentKey,
  runtime: Partial<AgentRuntime>,
): Promise<void> {
  const delta = runtime.tasksCompletedDelta ?? 0;
  await db
    .update(agents)
    .set({
      ...(runtime.status ? { status: runtime.status } : {}),
      ...(runtime.currentTask !== undefined ? { currentTask: runtime.currentTask } : {}),
      ...(runtime.progress !== undefined ? { progress: runtime.progress } : {}),
      ...(runtime.correlationId !== undefined ? { correlationId: runtime.correlationId } : {}),
      ...(runtime.cpuPct !== undefined ? { cpuPct: runtime.cpuPct } : {}),
      ...(runtime.memoryMb !== undefined ? { memoryMb: runtime.memoryMb } : {}),
      ...(delta > 0 ? { tasksCompleted: sql`${agents.tasksCompleted} + ${delta}` } : {}),
      ...(runtime.lastError !== undefined ? { lastError: runtime.lastError } : {}),
      ...(runtime.status === "running" ? { lastRunAt: now() } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(agents.orgId, orgId), eq(agents.key, key)));
}

/** Insert a structured task into the queue (FR-ORC-01). */
export async function enqueueTask(
  orgId: string,
  meta: AgentTaskMeta,
): Promise<typeof agentTasks.$inferSelect | null> {
  const agent = await getAgentByKey(orgId, meta.agentKey);
  if (!agent) return null;
  const [task] = await db
    .insert(agentTasks)
    .values({
      orgId,
      agentId: agent.id,
      type: meta.type,
      input: meta.input as never,
      status: "queued",
      progress: 0,
      priority: meta.priority ?? 0,
      dependencies: (meta.dependencies ?? []).join(","),
      correlationId: meta.correlationId ?? null,
    })
    .returning();
  return task;
}

/** Move a queued task to running. */
export async function startTask(taskId: string): Promise<void> {
  await db
    .update(agentTasks)
    .set({ status: "running", startedAt: now(), updatedAt: new Date() })
    .where(eq(agentTasks.id, taskId));
}

/** Complete a task with its output + confidence. */
export async function completeTask(
  taskId: string,
  output?: unknown,
  confidence?: number,
): Promise<void> {
  await db
    .update(agentTasks)
    .set({
      status: "complete",
      progress: 100,
      completedAt: now(),
      ...(output !== undefined ? { output: output as never } : {}),
      ...(confidence !== undefined ? { confidence } : {}),
      updatedAt: new Date(),
    })
    .where(eq(agentTasks.id, taskId));
}

/** Fail a task with a message. */
export async function failTask(taskId: string, error: string): Promise<void> {
  await db
    .update(agentTasks)
    .set({ status: "error", error, completedAt: now(), updatedAt: new Date() })
    .where(eq(agentTasks.id, taskId));
}

/** List agents for an org as AgentView rows (with live metrics). */
export async function listAgents(orgId: string): Promise<AgentView[]> {
  const rows = await db
    .select()
    .from(agents)
    .where(and(eq(agents.orgId, orgId), isNull(agents.archivedAt)))
    .orderBy(asc(agents.createdAt));

  return rows.map((a) => ({
    id: a.id,
    key: a.key as AgentKey,
    name: a.name,
    role: a.role,
    description: a.description ?? "",
    status: (a.status as AgentStatus) ?? "idle",
    currentTask: a.currentTask,
    progress: a.progress ?? 0,
    correlationId: a.correlationId,
    sources: (a.sources ?? []) as string[],
    version: a.version,
    cpuPct: a.cpuPct ?? 0,
    memoryMb: a.memoryMb ?? 0,
    tasksCompleted: a.tasksCompleted ?? 0,
    accuracy: a.accuracy ?? 0,
    tasksPerHour: a.tasksPerHour ?? 0,
    uptime: a.uptime ?? 100,
    lastRunAt: a.lastRunAt ? a.lastRunAt.toISOString() : null,
    lastError: a.lastError,
  }));
}

/** List the task queue for an org (optionally by status). */
export async function listAgentTasks(
  orgId: string,
  status?: string,
  correlationId?: string,
): Promise<AgentTaskView[]> {
  const conditions = [eq(agentTasks.orgId, orgId), isNull(agentTasks.archivedAt)];
  if (status) conditions.push(eq(agentTasks.status, status));
  if (correlationId) conditions.push(eq(agentTasks.correlationId, correlationId));

  const rows = await db
    .select()
    .from(agentTasks)
    .where(and(...conditions))
    .orderBy(desc(agentTasks.createdAt))
    .limit(100);

  const agentById = new Map<string, typeof agents.$inferSelect>();
  const agentRows = await db
    .select()
    .from(agents)
    .where(eq(agents.orgId, orgId));
  for (const a of agentRows) agentById.set(a.id, a);

  return rows.map((t) => {
    const agent = agentById.get(t.agentId);
    return {
      id: t.id,
      agentId: t.agentId,
      agentKey: agent?.key ?? t.agentId,
      agentName: agent?.name ?? "Unknown agent",
      type: t.type,
      description: describeTask(t),
      status: t.status,
      progress: t.progress ?? 0,
      priority: t.priority ?? 0,
      correlationId: t.correlationId,
      startedAt: t.startedAt ? t.startedAt.toISOString() : null,
      completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      createdAt: t.createdAt.toISOString(),
      error: t.error,
    };
  });
}

function describeTask(t: typeof agentTasks.$inferSelect): string {
  if (t.type === "research")
    return (t.input as { description?: string } | null)?.description ?? "Research investigation";
  if (t.type === "documentation")
    return (t.input as { description?: string } | null)?.description ?? "Log investigation activity";
  if (t.type === "summary")
    return (t.input as { description?: string } | null)?.description ?? "Prepare executive summary";
  if (t.type === "explain")
    return (t.input as { description?: string } | null)?.description ?? "Attach explanation payload";
  const input = t.input as { description?: string } | null;
  return input?.description ?? `${t.type} task`;
}