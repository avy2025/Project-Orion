/**
 * Timeline Events — append-only chronological record (FR-OT-01)
 *
 * Every corporate, leadership, workforce, technology, product, financial,
 * sales-engagement, or AI-detected event is appended — never overwritten.
 * Corrections are new versioned entries (SRS §8.7).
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
  timelineEventCategoryEnum,
  verificationStatusEnum,
} from "./helpers";
import { organizations } from "./organizations";
import { evidence } from "./evidence";

export const timelineEvents = pgTable(
  "timeline_events",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Subject (which entity this event is about) ─────────────────────
    subjectType: varchar("subject_type", { length: 64 }).notNull(),
    subjectId: fk("subject_id"),

    // ─── Event Content ──────────────────────────────────────────────────
    category: timelineEventCategoryEnum("category").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    eventDate: tsCol("event_date", { withTimezone: true }).notNull(),

    // ─── Quality Metadata ───────────────────────────────────────────────
    confidenceScore: real("confidence_score"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),

    /** Primary evidence for this event */
    primaryEvidenceId: fkNullable("primary_evidence_id").references(
      () => evidence.id,
    ),

    /** Source of discovery (agent name or "user") */
    discoveredBy: varchar("discovered_by", { length: 128 }),

    /**
     * If this event corrects a prior entry, reference the original.
     * The original is never modified — append-only rule (FR-OT-01).
     */
    correctsEventId: fkNullable("corrects_event_id"),

    // Note: no softDelete — timeline events are truly append-only.
    // The "archived" concept doesn't apply; corrections are new entries.
    ...timestamps,
  },
  (table) => [
    index("te_org_idx").on(table.orgId),
    index("te_subject_idx").on(
      table.orgId,
      table.subjectType,
      table.subjectId,
    ),
    index("te_date_idx").on(table.orgId, table.eventDate),
    index("te_category_idx").on(table.orgId, table.category),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertTimelineEventSchema = createInsertSchema(
  timelineEvents,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectTimelineEventSchema = createSelectSchema(timelineEvents);

export type InsertTimelineEvent = z.infer<typeof insertTimelineEventSchema>;
export type TimelineEvent = typeof timelineEvents.$inferSelect;
