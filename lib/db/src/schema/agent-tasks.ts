/**
 * Agent Tasks — the structured inter-agent message/queue table (FR-ORC-01)
 *
 * Every piece of work routed between agents (or queued for a single agent)
 * is a row here carrying a unique task ID, context, required inputs/outputs,
 * confidence, dependencies, status, and progress. This makes every agent
 * exchange traceable and auditable end to end (PRD §10.7 AI Capabilities).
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
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";
import { agents } from "./agents";

export const agentTasks = pgTable(
  "agent_tasks",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Routing (FR-ORC-01) ────────────────────────────────────────────────
    /** Owning agent (the one executing this task). */
    agentId: fk("agent_id").references(() => agents.id),
    /** High-level type: research | documentation | summary | explain | ... */
    type: varchar("type", { length: 64 }).notNull(),
    /** Structured context / required inputs (JSON). */
    input: jsonb("input"),
    /** Result outputs (JSON). */
    output: jsonb("output"),
    /** To whom the result was returned (agent key). */
    routedTo: varchar("routed_to", { length: 64 }),

    // ─── Lifecycle ─────────────────────────────────────────────────────────
    /** queued | running | complete | error */
    status: varchar("status", { length: 16 }).notNull().default("queued"),
    /** Progress 0–100. */
    progress: real("progress").notNull().default(0),
    priority: integer("priority").notNull().default(0),
    /** Confidence attached to the result (0–1). */
    confidence: real("confidence"),
    /** Dependencies (comma-separated task ids or agent keys). */
    dependencies: text("dependencies"),
    /** Correlation id (e.g. research session id) for end-to-end tracing. */
    correlationId: varchar("correlation_id", { length: 64 }),
    error: text("error"),

    startedAt: tsCol("started_at", { withTimezone: true }),
    completedAt: tsCol("completed_at", { withTimezone: true }),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("at_org_agent_idx").on(table.orgId, table.agentId),
    index("at_org_status_idx").on(table.orgId, table.status),
    index("at_org_correl_idx").on(table.orgId, table.correlationId),
    index("at_org_created_idx").on(table.orgId, table.createdAt),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertAgentTaskSchema = createInsertSchema(agentTasks).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectAgentTaskSchema = createSelectSchema(agentTasks);

export type InsertAgentTask = z.infer<typeof insertAgentTaskSchema>;
export type AgentTask = typeof agentTasks.$inferSelect;