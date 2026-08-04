/**
 * Organization (Tenant / Workspace)
 *
 * The top-level multi-tenant boundary (SRS §14.10).
 * Every other entity belongs to exactly one organization.
 * Tenant isolation is enforced at the query layer via org_id filters.
 */

import { pgTable, text, varchar, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, timestamps, softDelete } from "./helpers";

export const organizations = pgTable("organizations", {
  id: pk(),
  name: text("name").notNull(),
  slug: varchar("slug", { length: 128 }).notNull().unique(),
  domain: varchar("domain", { length: 255 }),
  logoUrl: text("logo_url"),

  /** Organization-level AI configuration (FR-ADM-03) */
  aiConfig: jsonb("ai_config").$type<{
    enabledAgents: string[];
    autoSendPolicy: "manual" | "low_risk_auto" | "full_auto";
    autoApproveKnowledgeCategories: string[];
  }>(),

  /** Maximum licensed users */
  maxUsers: varchar("max_users", { length: 10 }).default("50"),

  /** SSO / IdP settings (SRS §13.4) */
  ssoEnabled: boolean("sso_enabled").default(false),
  idpEntityId: text("idp_entity_id"),

  ...timestamps,
  ...softDelete,
});

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectOrganizationSchema = createSelectSchema(organizations);

export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Organization = typeof organizations.$inferSelect;
