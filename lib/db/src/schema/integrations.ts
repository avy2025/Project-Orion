/**
 * Integrations — CRM connections, sync runs, and field-level conflicts
 * (PRD §10.8, SRS §5.8 FR-CRM + UC-03)
 *
 * Node 1: `integration_connections` — a configured + authenticated connection
 * to an external provider (v1: HubSpot OAuth2 or Orbit's built-in mock for
 * sandbox/E2E). Carries encrypted token material, sync policy (mode, direction,
 * interval, conflict policy) and last-sync markers.
 *
 * Node 2: `integration_syncs` — one row per scheduled or on-demand sync run.
 * Every run is logged per FR-CRM-05 so the Integration Health surface can show
 * records read/created/updated, conflicts detected, and errors.
 *
 * Node 3: `field_conflicts` — the Conflict Resolution Center queue (UC-03 A2,
 * FR-CRM-03). When both systems hold a different value for the same field the
 * sync NEVER silently overwrites either side; instead a conflict row is opened
 * and a human (or an explicit documented policy) resolves it.
 */

import {
  pgTable,
  text,
  varchar,
  integer,
  boolean,
  jsonb,
  timestamp as tsCol,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import {
  pk,
  fk,
  fkNullable,
  timestamps,
  softDelete,
  integrationStatusEnum,
  syncDirectionEnum,
} from "./helpers";
import { organizations } from "./organizations";
import { users } from "./users";

/** Per-connection configuration surface (safe to return to the client). */
export interface IntegrationConfig {
  fieldMapping?: Record<string, string> | null;
  portalId?: string | null;
}

export const integrationConnections = pgTable(
  "integration_connections",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    // ─── Identity ─────────────────────────────────────────────────────────
    /** Provider slug: hubspot (future: salesforce, dynamics, zoho, pipedrive) */
    provider: varchar("provider", { length: 32 }).notNull(),
    /** Human-editable display name (e.g. "HubSpot — North America") */
    name: varchar("name", { length: 120 }).notNull(),
    /** OAuth account email / mock sandbox account email */
    accountEmail: varchar("account_email", { length: 320 }),

    // ─── Connection state (FR-CRM-01) ─────────────────────────────────────
    /** pending | connected | error | disabled */
    status: integrationStatusEnum("status").notNull().default("pending"),
    /** oauth2 (real HubSpot) | mock (built-in sandbox for dev/E2E) */
    authType: varchar("auth_type", { length: 16 }).notNull().default("oauth2"),
    /** Custom portal / pod url for sandbox tenants */
    hubUrl: varchar("hub_url", { length: 255 }),
    /** Opaque to clients; used by the sync engine only. */
    accessTokenEnc: text("access_token_enc"),
    refreshTokenEnc: text("refresh_token_enc"),
    tokenExpiresAt: tsCol("token_expires_at", { withTimezone: true }),

    /** Provider-specific configuration (field mapping, portal id, etc.) */
    config: jsonb("config").$type<IntegrationConfig>().default({}),

    // ─── Sync policy (FR-CRM-02/03) ───────────────────────────────────────
    /** inbound | outbound | bidirectional */
    syncDirection: syncDirectionEnum("sync_direction")
      .notNull()
      .default("inbound"),
    /** manual (on-demand only) | scheduled */
    syncMode: varchar("sync_mode", { length: 24 }).notNull().default("manual"),
    /** Interval in minutes when syncMode=scheduled */
    syncIntervalMinutes: integer("sync_interval_minutes").notNull().default(15),
    /**
     * review   → field conflicts route to the Conflict Resolution Center
     *            (never overwrite — UC-03 A2).
     * crm_wins → incoming CRM value overwrites Orion (documented policy).
     * orion_wins → Orion value is kept; CRM change is logged + skipped.
     */
    conflictPolicy: varchar("conflict_policy", { length: 24 })
      .notNull()
      .default("review"),

    // ─── Sync markers ─────────────────────────────────────────────────────
    lastSyncAt: tsCol("last_sync_at", { withTimezone: true }),
    lastSyncStatus: varchar("last_sync_status", { length: 24 }),
    lastError: text("last_error"),

    /** User who configured the connection */
    createdBy: fkNullable("created_by").references(() => users.id),

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index("intcon_org_idx").on(table.orgId),
    index("intcon_status_idx").on(table.orgId, table.status),
    index("intcon_provider_idx").on(table.orgId, table.provider),
  ],
);

export const integrationSyncs = pgTable(
  "integration_syncs",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    connectionId: fk("connection_id").references(() => integrationConnections.id),

    /** manual | scheduled */
    mode: varchar("mode", { length: 24 }).notNull(),
    /** inbound | outbound | bidirectional */
    direction: varchar("direction", { length: 24 }).notNull(),
    /** running | success | partial | failed */
    status: varchar("status", { length: 24 }).notNull().default("running"),
    message: text("message"),

    // ─── Counters (Integration Health / Trust Dashboard feed) ─────────────
    recordsRead: integer("records_read").notNull().default(0),
    recordsCreated: integer("records_created").notNull().default(0),
    recordsUpdated: integer("records_updated").notNull().default(0),
    recordsSkipped: integer("records_skipped").notNull().default(0),
    conflictsDetected: integer("conflicts_detected").notNull().default(0),
    /** Error strings surfaced on the Health surface (F1/F2 flows). */
    errors: jsonb("errors").$type<string[]>().default([]),

    startedAt: tsCol("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: tsCol("completed_at", { withTimezone: true }),

    ...timestamps,
  },
  (table) => [
    index("intsync_org_idx").on(table.orgId),
    index("intsync_conn_idx").on(table.connectionId),
    index("intsync_created_idx").on(table.orgId, table.createdAt),
  ],
);

/** Open/resolved/dismissed lifecycle for a queued conflict (UC-03 A2). */
export const fieldConflicts = pgTable(
  "field_conflicts",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    connectionId: fk("connection_id").references(() => integrationConnections.id),
    syncId: fkNullable("sync_id").references(() => integrationSyncs.id),

    // ─── Target record ────────────────────────────────────────────────────
    /** company | contact */
    recordType: varchar("record_type", { length: 24 }).notNull(),
    /** Orion row id (uuid) — plain varchar, polymorphic target. */
    recordId: varchar("record_id", { length: 36 }),
    /** External system record id. */
    externalId: varchar("external_id", { length: 255 }).notNull(),
    /** Human-readable record name for the queue UI. */
    recordName: text("record_name").notNull(),

    // ─── The conflict ─────────────────────────────────────────────────────
    field: varchar("field", { length: 64 }).notNull(),
    fieldLabel: varchar("field_label", { length: 64 }),
    orionValue: text("orion_value"),
    crmValue: text("crm_value"),
    crmModifiedAt: tsCol("crm_modified_at", { withTimezone: true }),

    // ─── Resolution state ─────────────────────────────────────────────────
    /** open | resolved | dismissed */
    status: varchar("status", { length: 16 }).notNull().default("open"),
    /** orion | crm | custom */
    resolution: varchar("resolution", { length: 16 }),
    resolvedValue: text("resolved_value"),
    notes: text("notes"),
    resolvedBy: fkNullable("resolved_by").references(() => users.id),
    resolvedAt: tsCol("resolved_at", { withTimezone: true }),

    ...timestamps,
  },
  (table) => [
    index("fc_org_idx").on(table.orgId),
    index("fc_status_idx").on(table.orgId, table.status),
    index("fc_record_idx").on(table.orgId, table.recordId),
    index("fc_conn_idx").on(table.connectionId),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertIntegrationConnectionSchema = createInsertSchema(
  integrationConnections,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectIntegrationConnectionSchema = createSelectSchema(
  integrationConnections,
);

export const insertIntegrationSyncSchema = createInsertSchema(integrationSyncs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertFieldConflictSchema = createInsertSchema(fieldConflicts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type IntegrationConnection = typeof integrationConnections.$inferSelect;
export type IntegrationSync = typeof integrationSyncs.$inferSelect;
export type FieldConflict = typeof fieldConflicts.$inferSelect;
export type InsertFieldConflict = z.infer<typeof insertFieldConflictSchema>;