/**
 * Campaign Recipients — contact enrollment + per-prospect journey state
 * (PRD §10.6, SRS §5.6 FR-OUT, UC-02)
 *
 * One row per (campaign, contact) enrollment. Carries the per-prospect
 * engagement state the Follow-Up Agent evaluates: step reached, last
 * engagement, and the opt-out marker. Opt-out enforcement (UC-02 F2) is
 * tracked here: once a recipient opts out, all further outreach on that
 * channel halts because every send is gated on this row.
 */

import {
  pgTable,
  text,
  varchar,
  integer,
  timestamp as tsCol,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";
import { campaigns } from "./campaigns";
import { contacts } from "./contacts";

export const campaignRecipients = pgTable(
  "campaign_recipients",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    campaignId: fk("campaign_id").references(() => campaigns.id),
    /** The enrolled contact (FK → contacts). */
    contactId: fk("contact_id").references(() => contacts.id),

    // ─── Journey State ─────────────────────────────────────────────────────
    /** enrolled | opted_out | completed | unsubscribed */
    status: varchar("status", { length: 24 }).notNull().default("enrolled"),
    /** Step in the journey reached (1 = initial outreach). */
    step: integer("step").notNull().default(1),
    /** Channel the recipient last interacted on. */
    lastChannel: varchar("last_channel", { length: 32 }),
    lastEngagedAt: tsCol("last_engaged_at", { withTimezone: true }),

    // ─── Opt-Out Enforcement (UC-02 F2) ────────────────────────────────────
    /** Set when the contact opts out / unsubscribes on this campaign. */
    optedOutAt: tsCol("opted_out_at", { withTimezone: true }),
    /** Human-readable opt-out / unsubscribe reason. */
    optOutReason: text("opt_out_reason"),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex("campaign_recipient_unique_idx").on(
      table.campaignId,
      table.contactId,
      table.orgId,
    ),
    index("cr_campaign_idx").on(table.campaignId),
    index("cr_contact_idx").on(table.contactId),
    index("cr_status_idx").on(table.orgId, table.status),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertCampaignRecipientSchema = createInsertSchema(
  campaignRecipients,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectCampaignRecipientSchema =
  createSelectSchema(campaignRecipients);

export type InsertCampaignRecipient = z.infer<
  typeof insertCampaignRecipientSchema
>;
export type CampaignRecipient = typeof campaignRecipients.$inferSelect;