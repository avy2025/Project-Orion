/**
 * Campaigns — outreach campaign definitions (PRD §10.6, SRS §5.6 FR-OUT, UC-02)
 *
 * A campaign is a named outreach effort across one or more channels. It owns
 * the target audience definition and the aggregate engagement metrics surfaced
 * on the Campaigns dashboard. Recipients are enrolled via CampaignRecipient
 * rows (see campaign-recipients.ts); each AI-drafted or approved message is an
 * OutreachMessage (see outreach-messages.ts).
 */

import {
  pgTable,
  text,
  varchar,
  integer,
  real,
  timestamp as tsCol,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, fkNullable, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";
import { users } from "./users";

export const campaigns = pgTable(
  "campaigns",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Identity ──────────────────────────────────────────────────────────
    /** User who created / owns this campaign */
    ownerId: fkNullable("owner_id"),
    name: text("name").notNull(),
    /** Segment / target-audience description shown on the card. */
    segment: text("segment"),
    /** Campaign objective used by the Email Agent for personalization. */
    objective: text("objective"),

    // ─── Channel Configuration (FR-OUT-01, FR-OUT-03) ──────────────────────
    /** email | linkedin | abm | multi-channel */
    channelType: varchar("channel_type", { length: 32 }).notNull().default("email"),

    // ─── Lifecycle ─────────────────────────────────────────────────────────
    /** draft | active | paused | completed */
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    startedAt: tsCol("started_at", { withTimezone: true }),
    completedAt: tsCol("completed_at", { withTimezone: true }),
    /** Next scheduled send (used by the campaign/Follow-Up execution loop). */
    nextSendAt: tsCol("next_send_at", { withTimezone: true }),

    // ─── Targets & AI Score ────────────────────────────────────────────────
    /** Target account count from the audience definition. */
    targetAccounts: integer("target_accounts").notNull().default(0),
    /** AI Performance Score 0–100 (computed from engagement + confidence). */
    aiScore: real("ai_score").notNull().default(0),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("campaigns_org_idx").on(table.orgId),
    index("campaigns_org_status_idx").on(table.orgId, table.status),
    index("campaigns_org_created_idx").on(table.orgId, table.createdAt),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertCampaignSchema = createInsertSchema(campaigns).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  targetAccounts: true,
  aiScore: true,
});

export const selectCampaignSchema = createSelectSchema(campaigns);

export type InsertCampaign = z.infer<typeof insertCampaignSchema>;
export type Campaign = typeof campaigns.$inferSelect;