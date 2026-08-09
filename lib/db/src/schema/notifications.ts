/**
 * Notifications — in-app notification feed (PRD §10.12, SRS §5.12 FR-NOT)
 *
 * Orion's centralized communication hub (FR-NOT-01): every notification-worthy
 * event — buying signal, campaign reply, contradiction, agent-task failure —
 * is appended here with a priority tag (critical | high | medium | informational)
 * and a suggested next action so users can act directly from the feed.
 *
 * Read/dismiss state is tracked per row (readAt). Preferences are stored on the
 * user (FR-NOT-02); for v1 the priority throttle is applied at creation time.
 */

import {
  pgTable,
  text,
  varchar,
  timestamp as tsCol,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, fkNullable, timestamps, notificationPriorityEnum } from "./helpers";
import { organizations } from "./organizations";
import { users } from "./users";

export const notifications = pgTable(
  "notifications",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    /** Recipient — null means org-wide (every user sees it). */
    userId: fkNullable("user_id").references(() => users.id),

    // ─── Content (FR-NOT-01: what happened + what to do next) ─────────────
    /** Machine category: buying_signal | campaign_reply | campaign_milestone |
     *  contradiction | agent_failure | research_complete | company_change | task_reminder */
    type: varchar("type", { length: 48 }).notNull(),
    /** Short headline shown in the feed. */
    title: text("title").notNull(),
    /** What happened + why it matters. */
    body: text("body").notNull(),
    /** AI-suggested next action (PRD §10.12 AI Recommendations). */
    suggestedAction: text("suggested_action"),

    /** Priority tag (FR-NOT-01). Defaults to medium on service failure. */
    priority: notificationPriorityEnum("priority").notNull().default("medium"),

    // ─── Entity links (jump-to-row) ───────────────────────────────────────
    entityType: varchar("entity_type", { length: 48 }),
    entityId: fkNullable("entity_id"),
    /** Frontend route (e.g. /campaigns/:id, /research/sessions/:id). */
    link: text("link"),

    // ─── Read state ───────────────────────────────────────────────────────
    readAt: tsCol("read_at", { withTimezone: true }),

    ...timestamps,
  },
  (table) => [
    index("notif_org_idx").on(table.orgId),
    index("notif_user_idx").on(table.orgId, table.userId),
    index("notif_unread_idx").on(table.orgId, table.userId, table.readAt),
    index("notif_prio_idx").on(table.orgId, table.priority),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectNotificationSchema = createSelectSchema(notifications);

export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notifications.$inferSelect;