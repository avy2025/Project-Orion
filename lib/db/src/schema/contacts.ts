/**
 * Contacts — people at companies
 *
 * Master data entity (SRS §12.3). References a Company.
 * Carries influence score (FR-RG-03) and its own lifecycle/verification metadata.
 */

import {
  pgTable,
  text,
  varchar,
  real,
  integer,
  jsonb,
  timestamp,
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
  objectLifecycleEnum,
  verificationStatusEnum,
} from "./helpers";
import { organizations } from "./organizations";
import { companies } from "./companies";

export const contacts = pgTable(
  "contacts",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    companyId: fkNullable("company_id").references(() => companies.id),

    // ─── Identity ─────────────────────────────────────────────────────────
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    linkedinUrl: text("linkedin_url"),
    avatarUrl: text("avatar_url"),

    // ─── Professional ─────────────────────────────────────────────────────
    jobTitle: text("job_title"),
    department: varchar("department", { length: 128 }),
    seniority: varchar("seniority", { length: 64 }),

    // ─── Scoring (FR-RG-03, FR-CI-03) ─────────────────────────────────────
    influenceScore: real("influence_score"),
    relationshipStrength: real("relationship_strength"),

    // ─── Lifecycle & Verification ─────────────────────────────────────────
    lifecycleState: objectLifecycleEnum("lifecycle_state")
      .notNull()
      .default("created"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),
    confidenceScore: real("confidence_score"),

    // ─── CRM Sync ─────────────────────────────────────────────────────────
    crmExternalId: varchar("crm_external_id", { length: 255 }),
    crmSource: varchar("crm_source", { length: 64 }),
    /** Last time a CRM sync reconciled this row (FR-CRM-05 audit) */
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),

    /** Communication channel preferences (inferred from FR-OUT-03) */
    preferredChannels: jsonb("preferred_channels").$type<string[]>(),

    version: integer("version").notNull().default(1),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("contacts_org_idx").on(table.orgId),
    index("contacts_company_idx").on(table.companyId),
    index("contacts_crm_idx").on(table.orgId, table.crmExternalId),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertContactSchema = createInsertSchema(contacts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  version: true,
});

export const selectContactSchema = createSelectSchema(contacts);

export type InsertContact = z.infer<typeof insertContactSchema>;
export type Contact = typeof contacts.$inferSelect;
