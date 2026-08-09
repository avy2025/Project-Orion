/**
 * Outreach Messages — AI-drafted and sent outreach (FR-OUT-01, FR-OUT-02,
 * FR-OUT-05, UC-02)
 *
 * Every message a campaign generates for a recipient is a row here. AI-drafted
 * messages carry an approval state (draft → pending_approval → approved /
 * rejected → sent) enforcing the human-approval gate (BR-SW-02 / FR-OUT-02),
 * a personalization rationale + fact-to-copy mapping (the Personalization
 * Inspector, FR-OUT-05), and the engagement outcomes (sent/replied) recorded
 * back to the Communication Timeline.
 */

import {
  pgTable,
  text,
  varchar,
  integer,
  real,
  jsonb,
  boolean,
  timestamp as tsCol,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, fkNullable, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";
import { campaigns } from "./campaigns";
import { campaignRecipients } from "./campaign-recipients";
import { contacts } from "./contacts";

export const outreachMessages = pgTable(
  "outreach_messages",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    campaignId: fk("campaign_id").references(() => campaigns.id),
    recipientId: fk("recipient_id").references(() => campaignRecipients.id),
    contactId: fk("contact_id").references(() => contacts.id),

    // ─── Content ───────────────────────────────────────────────────────────
    /** Channel this message targets (email for v1). */
    channel: varchar("channel", { length: 32 }).notNull().default("email"),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    /** True when the Email Agent wrote this (Inspector available only then). */
    aiGenerated: boolean("ai_generated").notNull().default(false),

    // ─── Approval Gate (FR-OUT-02) ─────────────────────────────────────────
    /**
     * draft | pending_approval | approved | rejected | sent
     * Nothing is ever "sent" without going through approval unless the org's
     * automation policy explicitly permits it (BR-SW-02 alternative flow).
     */
    approvalState: varchar("approval_state", { length: 24 })
      .notNull()
      .default("draft"),
    /** Whether this is a Follow-Up Agent suggestion (vs initial outreach). */
    isFollowUp: boolean("is_follow_up").notNull().default(false),
    /** Follow-up step (2 = first follow-up). */
    followUpStep: integer("follow_up_step").notNull().default(1),

    // ─── Explainability / Personalization (FR-OUT-01, FR-OUT-05) ───────────
    /** Confidence score 0–100 for the AI draft. */
    confidenceScore: real("confidence_score"),
    /** How the draft was personalized + which facts drove the copy. */
    personalization: jsonb("personalization"),
    /** Human-readable rationale shown above/beside the draft. */
    rationale: text("rationale"),

    // ─── Timeline / Engagement Outcomes ────────────────────────────────────
    /** Which timeline event was created when the message was "sent". */
    sentTimelineEventId: fkNullable("sent_timeline_event_id"),
    sentAt: tsCol("sent_at", { withTimezone: true }),
    repliedAt: tsCol("replied_at", { withTimezone: true }),
    replySnippet: text("reply_snippet"),
    meetingBookedAt: tsCol("meeting_booked_at", { withTimezone: true }),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("om_campaign_idx").on(table.campaignId),
    index("om_recipient_idx").on(table.recipientId),
    index("om_approval_idx").on(table.orgId, table.approvalState),
    index("om_channel_idx").on(table.orgId, table.channel),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertOutreachMessageSchema = createInsertSchema(
  outreachMessages,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectOutreachMessageSchema =
  createSelectSchema(outreachMessages);

export type InsertOutreachMessage = z.infer<
  typeof insertOutreachMessageSchema
>;
export type OutreachMessage = typeof outreachMessages.$inferSelect;