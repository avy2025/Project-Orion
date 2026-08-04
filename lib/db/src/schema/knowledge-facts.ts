/**
 * Knowledge Facts — the versioned, evidence-backed Knowledge Repository (FR-KR-01)
 *
 * Each fact is a single atomic piece of intelligence about a subject entity
 * (company or contact). Facts go through the Knowledge Approval Workflow
 * (FR-KR-03): discovered → validated → approved → archived.
 *
 * Every fact links to ≥1 Evidence record (BR-SW-03) via the fact_evidence
 * join table. Version history is maintained via the version column and
 * an explicit parent/child lineage (previousVersionId).
 */

import {
  pgTable,
  text,
  varchar,
  real,
  integer,
  timestamp as tsCol,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import {
  pk,
  fk,
  fkNullable,
  timestamps,
  softDelete,
  knowledgeReviewEnum,
  verificationStatusEnum,
} from "./helpers";
import { organizations } from "./organizations";
import { evidence } from "./evidence";

// ─── Knowledge Facts ────────────────────────────────────────────────────────

export const knowledgeFacts = pgTable(
  "knowledge_facts",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Subject Reference ────────────────────────────────────────────────
    /** The entity type this fact is about (company, contact, etc.) */
    subjectType: varchar("subject_type", { length: 64 }).notNull(),
    /** The entity ID this fact is about */
    subjectId: fk("subject_id"),

    // ─── Fact Content ─────────────────────────────────────────────────────
    /** Machine-readable category (e.g., "employee_count", "funding_round") */
    category: varchar("category", { length: 128 }).notNull(),
    /** Human-readable label for the fact */
    label: text("label").notNull(),
    /** The fact value (always stored as text; typed interpretation is by category) */
    value: text("value").notNull(),
    /** Optional structured value for complex facts */
    structuredValue: text("structured_value"), // JSON string

    // ─── Knowledge Lifecycle (SRS §8.2.1) ─────────────────────────────────
    reviewState: knowledgeReviewEnum("review_state")
      .notNull()
      .default("discovered"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),
    confidenceScore: real("confidence_score"),

    /** Freshness tracking (FR-KR-02) — how quickly this fact type decays */
    freshnessDecayDays: integer("freshness_decay_days").default(90),
    lastVerifiedAt: tsCol("last_verified_at", { withTimezone: true }),

    // ─── Versioning (SRS §12.7, BR-SW-08) ────────────────────────────────
    version: integer("version").notNull().default(1),
    previousVersionId: fkNullable("previous_version_id"),

    /** Who created/modified this version */
    modifiedBy: fkNullable("modified_by"),
    modificationReason: text("modification_reason"),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("kf_org_idx").on(table.orgId),
    index("kf_subject_idx").on(table.orgId, table.subjectType, table.subjectId),
    index("kf_category_idx").on(table.orgId, table.category),
    index("kf_review_idx").on(table.orgId, table.reviewState),
  ],
);

// ─── Fact ↔ Evidence join (many-to-many) ────────────────────────────────────

export const factEvidence = pgTable(
  "fact_evidence",
  {
    id: pk(),
    factId: fk("fact_id").references(() => knowledgeFacts.id),
    evidenceId: fk("evidence_id").references(() => evidence.id),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("fact_evidence_unique_idx").on(table.factId, table.evidenceId),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertKnowledgeFactSchema = createInsertSchema(
  knowledgeFacts,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  version: true,
});

export const selectKnowledgeFactSchema = createSelectSchema(knowledgeFacts);

export type InsertKnowledgeFact = z.infer<typeof insertKnowledgeFactSchema>;
export type KnowledgeFact = typeof knowledgeFacts.$inferSelect;
