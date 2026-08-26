/**
 * Provider Call Log — auditable record of every external data-provider call
 * (Phase 6 cost tracking & free-tier budget awareness).
 *
 * Each row tracks one discrete provider call (e.g. one Apollo Organization
 * Enrichment lookup, one Tavily /search request, one Wikipedia article fetch).
 * The creditCost column is nullable because Wikipedia is always free; Apollo
 * and Tavily each charge 1 credit per basic call.
 */

import {
  pgTable,
  text,
  varchar,
  real,
  index,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, fkNullable, timestamps } from "./helpers";
import { organizations } from "./organizations";

export const providerCallLog = pgTable(
  "provider_call_log",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    /** The research session (investigation) this call belongs to. */
    investigationId: fkNullable("investigation_id"),
    /** Registry key of the provider (e.g. "wikipedia", "apollo", "tavily-search"). */
    providerName: varchar("provider_name", { length: 64 }).notNull(),
    /** Call-type discriminator: "search" (Apollo enrichment), "basic"/"advanced" (Tavily depth), "lookup" (Wikipedia). */
    callType: varchar("call_type", { length: 64 }).notNull(),
    /** Numeric credit cost — null for always-free providers (Wikipedia). */
    creditCost: real("credit_cost"),
    ...timestamps,
  },
  (table) => [
    index("pcl_org_idx").on(table.orgId),
    index("pcl_session_idx").on(table.investigationId),
    index("pcl_provider_idx").on(table.orgId, table.providerName),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertProviderCallLogSchema = createInsertSchema(providerCallLog).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectProviderCallLogSchema = createSelectSchema(providerCallLog);

export type InsertProviderCallLog = z.infer<typeof insertProviderCallLogSchema>;
export type ProviderCallLog = typeof providerCallLog.$inferSelect;
