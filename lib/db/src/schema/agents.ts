/**
 * AI Agents — the orchestration registry (PRD §10.7, SRS §5.7 FR-ORC)
 *
 * One row per registered agent in an organization. Agents are the units of
 * the Multi-Agent Orchestration layer: each has an identity (id, name, role),
 * a live status, the task it is currently executing, and resource/usage
 * metrics surfaced on the Agent Fleet dashboard.
 *
 * Agents communicate through structured AgentTasks (see agent-tasks.ts)
 * carrying a task ID, context, inputs/outputs, confidence, and dependencies
 * (FR-ORC-01). Scope is enforced per agent (FR-ORC-03).
 */

import {
  pgTable,
  text,
  varchar,
  real,
  integer,
  jsonb,
  timestamp as tsCol,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";

export const agents = pgTable(
  "agents",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Identity (PRD §10.7 Core Features) ────────────────────────────────
    /** Stable agent key: research | documentation | personal_assistant | explainability | ... */
    key: varchar("key", { length: 64 }).notNull(),
    /** Display name (e.g. "Research Agent"). */
    name: text("name").notNull(),
    /** One-line role description. */
    role: text("role").notNull(),
    /** Longer description shown on the Agent Fleet card. */
    description: text("description"),
    /** Data-source or capability tags surfaced in the UI. */
    sources: jsonb("sources"),
    /** Authorized scopes this agent may touch (FR-ORC-03). */
    scope: jsonb("scope"),
    version: varchar("version", { length: 32 }).notNull().default("1.0.0"),

    // ─── Live Status ───────────────────────────────────────────────────────
    /** idle | running | queued | paused | error */
    status: varchar("status", { length: 16 }).notNull().default("idle"),
    /** Human-readable description of the current task. */
    currentTask: text("current_task"),
    /** Progress of the current task 0–100. */
    progress: real("progress").notNull().default(0),
    /** Correlation id (e.g. research session id) the current task belongs to. */
    correlationId: varchar("correlation_id", { length: 64 }),
    lastError: text("last_error"),
    lastRunAt: tsCol("last_run_at", { withTimezone: true }),

    // ─── Resource / Usage Metrics ──────────────────────────────────────────
    /** CPU utilization percentage (live estimate 0–100). */
    cpuPct: real("cpu_pct").notNull().default(0),
    /** Memory usage in MB (live estimate). */
    memoryMb: real("memory_mb").notNull().default(0),
    /** Lifetime task count. */
    tasksCompleted: integer("tasks_completed").notNull().default(0),
    /** Average historical accuracy / confidence 0–100. */
    accuracy: real("accuracy").notNull().default(0),
    /** Tasks processed per hour (rolling). */
    tasksPerHour: real("tasks_per_hour").notNull().default(0),
    /** Uptime percentage 0–100. */
    uptime: real("uptime").notNull().default(100),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex("agents_org_key_idx").on(table.orgId, table.key),
    index("agents_status_idx").on(table.orgId, table.status),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertAgentSchema = createInsertSchema(agents).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectAgentSchema = createSelectSchema(agents);

export type InsertAgent = z.infer<typeof insertAgentSchema>;
export type Agent = typeof agents.$inferSelect;
