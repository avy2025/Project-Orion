/**
 * Evidence — source attribution for every fact (BR-SW-03, BR-SW-20)
 *
 * Every fact in the Knowledge Repository must trace to ≥1 Evidence object.
 * Evidence carries source, date, reliability, and verification status (FR-RC-02).
 */

import {
  pgTable,
  text,
  varchar,
  real,
  timestamp as tsCol,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import {
  pk,
  fk,
  fkNullable,
  timestamps,
  softDelete,
  evidenceSourceTypeEnum,
  verificationStatusEnum,
} from "./helpers";
import { organizations } from "./organizations";

export const evidence = pgTable(
  "evidence",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Source Attribution (FR-RC-02) ─────────────────────────────────────
    sourceType: evidenceSourceTypeEnum("source_type").notNull(),
    sourceUrl: text("source_url"),
    sourceName: text("source_name"),
    sourceDate: tsCol("source_date", { withTimezone: true }),

    /** Raw content or excerpt from the source */
    content: text("content"),
    contentHash: varchar("content_hash", { length: 128 }),

    // ─── Quality Metadata ─────────────────────────────────────────────────
    reliabilityScore: real("reliability_score"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),

    /** Which AI agent or user created this evidence */
    collectedBy: varchar("collected_by", { length: 128 }),
    /** The research investigation this evidence is part of */
    investigationId: fkNullable("investigation_id"),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("evidence_org_idx").on(table.orgId),
    index("evidence_source_type_idx").on(table.orgId, table.sourceType),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertEvidenceSchema = createInsertSchema(evidence).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectEvidenceSchema = createSelectSchema(evidence);

export type InsertEvidence = z.infer<typeof insertEvidenceSchema>;
export type Evidence = typeof evidence.$inferSelect;
