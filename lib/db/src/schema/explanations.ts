/**
 * Explanations — reusable explainability payload store (SRS §5.10 FR-XAI, UC-04)
 *
 * Every AI-generated recommendation, insight, prediction, or action carries an
 * explanation payload: contributing evidence IDs, the confidence calculation,
 * and the contributing agent(s) (FR-XAI-01, PRD §10.10). This table persists
 * that payload at generation time so the "Why?" control can return real
 * evidence + confidence + agents for the lifetime of the recommendation —
 * never reconstructing it after the fact and never surfacing an AI object
 * without one.
 *
 * targetType + targetId identify the AI-generated object (e.g.
 * ("research_finding", "<findingId>") or ("company_signal", "<id>")).
 */

import {
  pgTable,
  text,
  varchar,
  real,
  jsonb,
  timestamp as tsCol,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";

export const explanations = pgTable(
  "explanations",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Target object ────────────────────────────────────────────────────
    /** Type of AI-generated object: research_finding | company_signal | knowledge_fact | agent | score | ... */
    targetType: varchar("target_type", { length: 64 }).notNull(),
    /** Id of the AI-generated object. */
    targetId: varchar("target_id", { length: 256 }).notNull(),
    /** Human-readable title of the object being explained. */
    title: text("title").notNull(),
    /** Plain-language rationale (PRD §10.10 Explainer narrative). */
    rationale: text("rationale").notNull(),

    // ─── Explanation payload (FR-XAI-01) ───────────────────────────────────
    /** Contributing evidence IDs ([]) — the evidence behind this object. */
    evidenceIds: jsonb("evidence_ids"),
    /** Confidence score 0–1 with a short calculation description. */
    confidenceScore: real("confidence_score"),
    confidenceDescription: text("confidence_description"),
    /** Contributing agents: [{key, name, role}] — who produced this. */
    agents: jsonb("agents"),
    /** Optional: alternatives considered (PRD §10.10 Alternative AI). */
    alternatives: jsonb("alternatives"),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex("expl_target_unique_idx").on(table.orgId, table.targetType, table.targetId),
    index("expl_org_idx").on(table.orgId),
    index("expl_target_idx").on(table.orgId, table.targetType),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertExplanationSchema = createInsertSchema(explanations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectExplanationSchema = createSelectSchema(explanations);

export type InsertExplanation = z.infer<typeof insertExplanationSchema>;
export type Explanation = typeof explanations.$inferSelect;