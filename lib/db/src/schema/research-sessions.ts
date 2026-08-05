/**
 * Research Sessions — persistent AI research investigations (PRD §10.3, UC-01)
 *
 * Each session captures a single autonomous research investigation run by the
 * Research Agent: its objective, the research plan used, live progress/status
 * (percent complete, elapsed time, running sub-agents), and the synthesized
 * findings/evidence/sources/confidence surfaced in the Research Center UI.
 *
 * Findings are NOT denormalized only here — each discrete finding is also
 * persisted as an Evidence + KnowledgeFact pair (BR-SW-03, BR-SW-20) by the
 * Research Agent so the Knowledge Repository is the durable source of truth.
 * This table carries the session-level state projection (events, agent status,
 * confidence breakdown, contradiction flags) the Research Center renders.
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
import { pk, fk, fkNullable, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";
import { users } from "./users";
import { companies } from "./companies";

export const researchSessions = pgTable(
  "research_sessions",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Ownership ──────────────────────────────────────────────────────
    /** User who initiated the investigation */
    userId: fkNullable("user_id").references(() => users.id),
    /** Subject company (nullable for free-form/topic research) */
    companyId: fkNullable("company_id").references(() => companies.id),
    /** Denormalized subject label for display */
    companyName: text("company_name"),

    // ─── Investigation Definition (FR-RC-01) ────────────────────────────
    /** Research Plan type: sales_discovery | competitor_analysis | investment_due_diligence | partnership_evaluation | custom */
    planType: varchar("plan_type", { length: 64 }).notNull().default("custom"),
    title: text("title").notNull(),
    objective: text("objective").notNull(),
    /** Original free-text query or plan prompt */
    query: text("query"),

    // ─── Live Status (polled by the UI) ─────────────────────────────────
    /** queued | running | complete | no_findings | incomplete | error */
    status: varchar("status", { length: 32 }).notNull().default("queued"),
    /** Percent complete 0–100 (FR-RC live status) */
    progress: real("progress").notNull().default(0),
    /** Elapsed time in seconds for the UI duration readout */
    elapsedSeconds: integer("elapsed_seconds").notNull().default(0),
    startedAt: tsCol("started_at", { withTimezone: true }),
    completedAt: tsCol("completed_at", { withTimezone: true }),

    // ─── Session State Projection (JSON snapshots for the UI) ────────────
    /** Research Agent activity rows: {name, task, status, progress, duration} */
    agents: jsonb("agents"),
    /** Session Timeline events: {time, event, detail, type} */
    events: jsonb("events"),
    /** Synthesized findings: {id, title, detail, confidence, tag, tagColor, ...} */
    findings: jsonb("findings"),
    /** Evidence gathered: {id, title, snippet, source, date, relevance, url} */
    evidence: jsonb("evidence"),
    /** Sources consulted: {name, type, records, status, sync} */
    sources: jsonb("sources"),
    /** Extracted facts: {fact, category, verified} */
    facts: jsonb("facts"),
    /** Confidence score + breakdown: {overall, breakdown} */
    confidence: jsonb("confidence"),
    /** Contradictions flagged for user resolution (FR-RC-04): [{title, detail}] */
    contradictions: jsonb("contradictions"),
    /** Executive summary of the investigation (UC-01 step 5) */
    summary: text("summary"),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("rs_org_idx").on(table.orgId),
    index("rs_company_idx").on(table.orgId, table.companyId),
    index("rs_status_idx").on(table.orgId, table.status),
    index("rs_created_idx").on(table.orgId, table.createdAt),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertResearchSessionSchema = createInsertSchema(researchSessions)
  .omit({
    id: true,
    createdAt: true,
    updatedAt: true,
    archivedAt: true,
    elapsedSeconds: true,
  })
  .extend({
    planType: z.enum([
      "sales_discovery",
      "competitor_analysis",
      "investment_due_diligence",
      "partnership_evaluation",
      "custom",
    ]),
  });

export const selectResearchSessionSchema = createSelectSchema(researchSessions);

export type InsertResearchSession = z.infer<
  typeof insertResearchSessionSchema
>;
export type ResearchSession = typeof researchSessions.$inferSelect;
