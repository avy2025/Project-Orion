/**
 * Companies — the "Digital Twin" (FR-CI-01)
 *
 * Master data entity (SRS §12.3). A single canonical representation
 * referenced by contacts, evidence, timeline events, and relationship edges.
 * Carries a Company Health Score (FR-CI-02) that is recalculated on new events.
 */

import {
  pgTable,
  text,
  varchar,
  integer,
  real,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import {
  pk,
  fk,
  timestamps,
  softDelete,
  objectLifecycleEnum,
  verificationStatusEnum,
} from "./helpers";
import { organizations } from "./organizations";

export const companies = pgTable(
  "companies",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Identity ─────────────────────────────────────────────────────────
    name: text("name").notNull(),
    domain: varchar("domain", { length: 255 }),
    logoUrl: text("logo_url"),
    description: text("description"),

    // ─── Firmographics ────────────────────────────────────────────────────
    industry: varchar("industry", { length: 128 }),
    employeeCount: integer("employee_count"),
    annualRevenue: varchar("annual_revenue", { length: 64 }),
    foundedYear: integer("founded_year"),
    headquarters: text("headquarters"),
    website: text("website"),

    // ─── Technology Stack ─────────────────────────────────────────────────
    /** Known technologies (json array of strings) */
    techStack: jsonb("tech_stack").$type<string[]>().default([]),

    // ─── Scores (FR-CI-02) ────────────────────────────────────────────────
    healthScore: real("health_score"),
    healthScoreFactors: jsonb("health_score_factors").$type<
      Record<string, number>
    >(),

    // ─── Lifecycle & Verification (SRS §9.5, §12.5) ──────────────────────
    lifecycleState: objectLifecycleEnum("lifecycle_state")
      .notNull()
      .default("created"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),
    confidenceScore: real("confidence_score"),

    /** CRM external ID for sync (FR-CRM-01) */
    crmExternalId: varchar("crm_external_id", { length: 255 }),
    crmSource: varchar("crm_source", { length: 64 }),
    /** Last time a CRM sync reconciled this row (FR-CRM-05 audit) */
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),

    /** Version counter for optimistic locking (SRS §12.7) */
    version: integer("version").notNull().default(1),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("companies_org_idx").on(table.orgId),
    index("companies_domain_idx").on(table.orgId, table.domain),
    index("companies_crm_idx").on(table.orgId, table.crmExternalId),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertCompanySchema = createInsertSchema(companies).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  version: true,
});

export const selectCompanySchema = createSelectSchema(companies);

export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type Company = typeof companies.$inferSelect;
