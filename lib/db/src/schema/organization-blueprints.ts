/**
 * Organization Blueprints (FR-ADM-04)
 *
 * Saved, versioned snapshots of an organization's configuration: dashboard
 * layouts, AI agent settings, enabled integrations, role assignments, and
 * approved knowledge categories. Admins can save the current state as a
 * blueprint and later deploy it (restore) to roll back or replicate a
 * configuration.
 */

import { pgTable, text, varchar, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, timestamps, softDelete } from "./helpers";
import { organizations } from "./organizations";

export const organizationBlueprints = pgTable("organization_blueprints", {
  id: pk(),
  orgId: fk("org_id").references(() => organizations.id),

  name: text("name").notNull(),
  description: text("description"),

  /** Full configuration snapshot (dashboard, AI config, roles, integrations). */
  config: jsonb("config").$type<Record<string, unknown>>().notNull(),

  /** Created by — user id or "system". */
  createdBy: varchar("created_by", { length: 255 }),

  /** Timestamp of the last time this blueprint was deployed. */
  deployedAt: timestamp("deployed_at", { withTimezone: true }),

  ...timestamps,
  ...softDelete,
});

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertOrganizationBlueprintSchema = createInsertSchema(
  organizationBlueprints,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  deployedAt: true,
});

export const selectOrganizationBlueprintSchema = createSelectSchema(
  organizationBlueprints,
);

export type InsertOrganizationBlueprint = z.infer<
  typeof insertOrganizationBlueprintSchema
>;
export type OrganizationBlueprint =
  typeof organizationBlueprints.$inferSelect;
