/**
 * Audit Log — tamper-evident history of significant activity (FR-SEC-03)
 *
 * Immutable. Every significant user or AI action is recorded with actor,
 * timestamp, action, and affected object. Audit records cannot be edited
 * or deleted through any user-facing function (SRS §14.7).
 *
 * Audit-critical actions must not proceed if the audit write fails (FR-SEC-03).
 */

import { pgTable, text, varchar, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, fkNullable, auditActionEnum } from "./helpers";
import { organizations } from "./organizations";
import { sql } from "drizzle-orm";
import { timestamp } from "drizzle-orm/pg-core";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Actor ──────────────────────────────────────────────────────────
    /** User ID if human, agent name if AI */
    actorId: varchar("actor_id", { length: 255 }).notNull(),
    actorType: varchar("actor_type", { length: 32 }).notNull(), // "user" | "agent" | "system"
    actorIp: varchar("actor_ip", { length: 45 }),

    // ─── Action ─────────────────────────────────────────────────────────
    action: auditActionEnum("action").notNull(),
    resourceType: varchar("resource_type", { length: 64 }).notNull(),
    resourceId: varchar("resource_id", { length: 36 }).notNull(),

    // ─── Details ────────────────────────────────────────────────────────
    /** Human-readable summary of what happened */
    summary: text("summary"),
    /** Machine-readable diff or detail payload */
    details: jsonb("details"),
    /** Previous state for change tracking */
    previousState: jsonb("previous_state"),

    // ─── Immutable timestamp (no updatedAt — audit logs are write-once) ─
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("audit_org_idx").on(table.orgId),
    index("audit_actor_idx").on(table.orgId, table.actorId),
    index("audit_resource_idx").on(
      table.orgId,
      table.resourceType,
      table.resourceId,
    ),
    index("audit_action_idx").on(table.orgId, table.action),
    index("audit_created_idx").on(table.orgId, table.createdAt),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  createdAt: true,
});

export const selectAuditLogSchema = createSelectSchema(auditLogs);

export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;
