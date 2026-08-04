/**
 * Relationship Edges — the Relationship Graph (FR-RG-01)
 *
 * First-class entities connecting any two business objects (SRS §12.2).
 * Each edge carries a relationship-strength score, confidence, and cited
 * evidence (FR-RG-03). Edges require valid source objects at creation (BR-SW-04).
 *
 * Deletion is subject to approval and historical state is preserved (BR-SW-13).
 */

import {
  pgTable,
  text,
  varchar,
  real,
  integer,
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
  relationshipTypeEnum,
  verificationStatusEnum,
} from "./helpers";
import { organizations } from "./organizations";
import { evidence } from "./evidence";

export const relationshipEdges = pgTable(
  "relationship_edges",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Source Node ──────────────────────────────────────────────────────
    sourceType: varchar("source_type", { length: 64 }).notNull(),
    sourceId: fk("source_id"),

    // ─── Target Node ──────────────────────────────────────────────────────
    targetType: varchar("target_type", { length: 64 }).notNull(),
    targetId: fk("target_id"),

    // ─── Edge Metadata ────────────────────────────────────────────────────
    relationshipType: relationshipTypeEnum("relationship_type").notNull(),
    label: text("label"),
    description: text("description"),

    // ─── Scoring (FR-RG-03) ───────────────────────────────────────────────
    strengthScore: real("strength_score"),
    confidenceScore: real("confidence_score"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),

    /** Primary evidence backing this relationship */
    primaryEvidenceId: fkNullable("primary_evidence_id").references(
      () => evidence.id,
    ),

    version: integer("version").notNull().default(1),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("rel_org_idx").on(table.orgId),
    index("rel_source_idx").on(
      table.orgId,
      table.sourceType,
      table.sourceId,
    ),
    index("rel_target_idx").on(
      table.orgId,
      table.targetType,
      table.targetId,
    ),
    index("rel_type_idx").on(table.orgId, table.relationshipType),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertRelationshipEdgeSchema = createInsertSchema(
  relationshipEdges,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  version: true,
});

export const selectRelationshipEdgeSchema =
  createSelectSchema(relationshipEdges);

export type InsertRelationshipEdge = z.infer<
  typeof insertRelationshipEdgeSchema
>;
export type RelationshipEdge = typeof relationshipEdges.$inferSelect;
