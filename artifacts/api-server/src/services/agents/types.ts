/**
 * Agent abstraction — shared types for the Multi-Agent Orchestration layer
 * (PRD §10.7, SRS §5.7 FR-ORC)
 *
 * Every agent in Orion implements the same contract: identity (id, name,
 * role), status, the task it is currently executing, and resource/usage
 * metrics. Agents communicate via structured AgentTasks (FR-ORC-01), each
 * carrying a task ID, context/inputs, outputs, confidence, and dependencies
 * so every exchange is logged and traceable end to end.
 */

/** Canonical agent keys registered in the org fleet. */
export type AgentKey =
  | "research"
  | "documentation"
  | "personal_assistant"
  | "explainability"
  | "web_intelligence"
  | "data_synthesis"
  | "fact_verification"
  | "email"
  | "follow_up";

export type AgentStatus = "idle" | "running" | "queued" | "paused" | "error";

/** Registerable agent definition (the static half of an agent). */
export interface AgentDefinition {
  key: AgentKey;
  name: string;
  role: string;
  description: string;
  /** Data-source / capability tags shown in the Agent Fleet UI. */
  sources: string[];
  /** Authorized scopes this agent may touch (FR-ORC-03). */
  scope: string[];
  version: string;
}

/** Structured task routed between/queued for an agent (FR-ORC-01). */
export interface AgentTaskMeta {
  agentKey: AgentKey;
  type: string;
  input?: unknown;
  correlationId?: string;
  priority?: number;
  dependencies?: string[];
}

/** Runtime metrics snapshot for an agent row. */
export interface AgentRuntime {
  status: AgentStatus;
  currentTask?: string | null;
  progress?: number;
  correlationId?: string | null;
  cpuPct?: number;
  memoryMb?: number;
  tasksCompletedDelta?: number;
  lastError?: string | null;
}

// ─── UI-facing shape (what GET /agents returns) ─────────────────────────────

export interface AgentView {
  id: string;
  key: AgentKey;
  name: string;
  role: string;
  description: string;
  status: AgentStatus;
  currentTask: string | null;
  progress: number;
  correlationId: string | null;
  sources: string[];
  version: string;
  cpuPct: number;
  memoryMb: number;
  tasksCompleted: number;
  accuracy: number;
  tasksPerHour: number;
  uptime: number;
  lastRunAt: string | null;
  lastError: string | null;
}

/** Task queue row returned to the Agent Fleet UI. */
export interface AgentTaskView {
  id: string;
  agentId: string;
  agentKey: AgentKey | string;
  agentName: string;
  type: string;
  description: string;
  status: string;
  progress: number;
  priority: number;
  correlationId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  error: string | null;
}