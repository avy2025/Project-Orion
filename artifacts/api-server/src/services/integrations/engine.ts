/**
 * Sync Engine (SRS §5.8 FR-CRM, UC-03)
 *
 * Pulls changed records from a connected CRM and reconciles them into Orion's
 * master data (companies/contacts). Conflict handling honors the connection's
 * conflictPolicy:
 *
 *   review     → a differing value on a populated Orion field opens a
 *                `field_conflicts` row and is NEVER written (UC-03 A2,
 *                FR-CRM-03). A crm_conflict notification is raised.
 *   crm_wins   → the incoming CRM value overwrites Orion (explicit policy).
 *   orion_wins → Orion's value is kept; the CRM change is logged + skipped.
 *
 * Every run writes an `integration_syncs` log row (FR-CRM-05) that feeds the
 * Integration Health surface. Failures (expired token, rate limit) are logged
 * and surface as an admin notification (UC-03 F1/F2).
 */

import { eq, and, or, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  integrationConnections,
  integrationSyncs,
  fieldConflicts,
  companies,
  contacts,
  type IntegrationConnection,
  type IntegrationSync,
} from "@workspace/db/schema";
import { NotFoundError } from "../../middlewares/error-handler";
import { createNotification } from "../notifications/service";
import { buildAdapter } from "./connections";
import {
  CrmCompanyRecord,
  CrmContactRecord,
  CrmProviderAdapter,
} from "./types";

const EPOCH = new Date(0);

// ─── Field maps ──────────────────────────────────────────────────────────────

type ScalarValue = string | number | null;

interface FieldDelta {
  /** Orion column to write on apply. */
  orionField: keyof typeof companies.$inferSelect | keyof typeof contacts.$inferSelect;
  label: string;
  value: ScalarValue;
}

const COMPANY_FIELDS: Array<{ key: string; label: string; pick: (c: CrmCompanyRecord) => ScalarValue }> = [
  { key: "name", label: "Name", pick: (c) => c.name },
  { key: "domain", label: "Domain", pick: (c) => c.domain },
  { key: "industry", label: "Industry", pick: (c) => c.industry },
  { key: "annualRevenue", label: "Annual Revenue", pick: (c) => c.annualRevenue },
  { key: "employeeCount", label: "Employees", pick: (c) => c.employeeCount },
  { key: "website", label: "Website", pick: (c) => c.website },
  { key: "headquarters", label: "Headquarters", pick: (c) => c.headquarters },
  { key: "description", label: "Description", pick: (c) => c.description },
];

const CONTACT_FIELDS: Array<{ key: string; label: string; pick: (c: CrmContactRecord) => ScalarValue }> = [
  { key: "firstName", label: "First Name", pick: (c) => c.firstName },
  { key: "lastName", label: "Last Name", pick: (c) => c.lastName },
  { key: "email", label: "Email", pick: (c) => c.email },
  { key: "phone", label: "Phone", pick: (c) => c.phone },
  { key: "jobTitle", label: "Job Title", pick: (c) => c.jobTitle },
  { key: "department", label: "Department", pick: (c) => c.department },
];

const syncGuard = new Set<string>();

export interface RunSyncResult {
  sync: IntegrationSync;
  connection: IntegrationConnection;
}

function norm(v: ScalarValue): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length === 0 ? null : s;
}

// ─── Main ────────────────────────────────────────────────────────────────────

export async function runSync(
  orgId: string,
  connectionId: string,
  mode: "manual" | "scheduled" = "manual",
): Promise<RunSyncResult> {
  if (syncGuard.has(connectionId)) {
    throw new Error("A sync is already running for this connection");
  }
  syncGuard.add(connectionId);

  let syncId: string | null = null;
  try {
    const [conn] = await db
      .select()
      .from(integrationConnections)
      .where(
        and(
          eq(integrationConnections.orgId, orgId),
          eq(integrationConnections.id, connectionId),
          isNull(integrationConnections.archivedAt),
        ),
      )
      .limit(1);
    if (!conn) throw new NotFoundError("Integration connection", connectionId);

    if (conn.status !== "connected" && conn.status !== "error") {
      throw new Error("Connection is not in a connected state");
    }

    const adapter = buildAdapter(conn);
    const since = conn.lastSyncAt ?? EPOCH;

    const [syncRow] = await db
      .insert(integrationSyncs)
      .values({
        orgId,
        connectionId,
        mode,
        direction: conn.syncDirection,
        status: "running",
      })
      .returning();
    syncId = syncRow.id;

    const state: Counters = { read: 0, created: 0, updated: 0, skipped: 0, conflicts: 0 };
    const errors: string[] = [];

    try {
      if (conn.syncDirection !== "outbound") {
        await pullCompanies(adapter, orgId, conn, since, state, errors);
        await pullContacts(adapter, orgId, conn, since, state, errors);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
      await notifyAdmin(orgId, conn, msg);
    }

    const status: IntegrationSync["status"] =
      errors.length > 0 ? "failed" : state.conflicts > 0 && state.created === 0 && state.updated === 0 ? "partial" : "success";

    await db
      .update(integrationConnections)
      .set({
        lastSyncAt: new Date(),
        lastSyncStatus: status,
        lastError: errors.length > 0 ? errors[0] : null,
        status: errors.length > 0 ? "error" : conn.status,
      })
      .where(eq(integrationConnections.id, connectionId));

    await db
      .update(integrationSyncs)
      .set({
        status,
        message: summaryMessage(state, errors),
        recordsRead: state.read,
        recordsCreated: state.created,
        recordsUpdated: state.updated,
        recordsSkipped: state.skipped,
        conflictsDetected: state.conflicts,
        errors,
        completedAt: new Date(),
      })
      .where(eq(integrationSyncs.id, syncId));

    const [finalSync] = await db
      .select()
      .from(integrationSyncs)
      .where(eq(integrationSyncs.id, syncId));
    return { sync: finalSync, connection: { ...conn, lastSyncAt: new Date(), lastSyncStatus: status } };
  } finally {
    syncGuard.delete(connectionId);
    void syncId;
  }
}

interface Counters {
  read: number;
  created: number;
  updated: number;
  skipped: number;
  conflicts: number;
}

// ─── Companies ───────────────────────────────────────────────────────────────

async function pullCompanies(
  adapter: CrmProviderAdapter,
  orgId: string,
  conn: IntegrationConnection,
  since: Date,
  state: Counters,
  errors: string[],
): Promise<void> {
  let cursor: string | null = null;
  for (let page = 0; page < 20; page++) {
    const { records, hasMore, cursor: nextCursor } = await retryable(() =>
      adapter.getChangedCompanies(since, cursor),
    );
    for (const rec of records) {
      state.read++;
      await reconcileCompany(orgId, conn, rec, state);
    }
    if (!hasMore) break;
    cursor = nextCursor ?? null;
    if (!cursor) break;
  }
  void errors;
}

async function reconcileCompany(
  orgId: string,
  conn: IntegrationConnection,
  rec: CrmCompanyRecord,
  state: Counters,
): Promise<void> {
  const byExternal = rec.externalId
    ? await db.select().from(companies).where(
        and(eq(companies.orgId, orgId), eq(companies.crmExternalId, rec.externalId)),
      ).limit(1)
    : [];
  const existing = byExternal[0] ?? (rec.domain
      ? (await db.select().from(companies).where(
          and(eq(companies.orgId, orgId), eq(companies.domain, rec.domain)),
        ).limit(1))[0]
      : undefined);

  if (!existing) {
    await db.insert(companies).values({
      orgId,
      name: rec.name,
      domain: rec.domain,
      industry: rec.industry,
      annualRevenue: rec.annualRevenue,
      employeeCount: rec.employeeCount,
      website: rec.website,
      headquarters: rec.headquarters,
      description: rec.description,
      crmExternalId: rec.externalId,
      crmSource: conn.provider,
      lastSyncedAt: new Date(),
      lifecycleState: "created",
    }).onConflictDoNothing();
    state.created++;
    return;
  }

  // Compare each mapped field against existing Orion values.
  let wrote = false;
  let skippedHere = false;
  const deltas: FieldDelta[] = [];
  for (const f of COMPANY_FIELDS) {
    const crm = norm(f.pick(rec));
    const own = norm((existing as unknown as Record<string, unknown>)[f.key] as ScalarValue);
    if (crm == null) continue; // provider sent nothing for this field
    if (own !== null && own !== crm) {
      // Two populated, differing values → policy decides.
      if (conn.conflictPolicy === "review") {
        await upsertConflict({
          orgId,
          conn,
          recordType: "company",
          recordId: existing.id,
          externalId: rec.externalId,
          recordName: existing.name,
          field: f.key,
          fieldLabel: f.label,
          orionValue: own,
          crmValue: crm,
          crmModifiedAt: rec.modifiedAt,
          state,
        });
        continue;
      }
      if (conn.conflictPolicy === "orion_wins") {
        skippedHere = true;
        continue;
      }
    }
    if (own !== crm) {
      deltas.push({ orionField: f.key as never, label: f.label, value: crm });
    }
  }

  if (deltas.length > 0) {
    const patch: Record<string, unknown> = { lastSyncedAt: new Date() };
    for (const d of deltas) patch[d.orionField as string] = d.value;
    await db.update(companies).set(patch).where(eq(companies.id, existing.id));
    wrote = true;
  }

  if (wrote) state.updated++;
  else if (skippedHere) state.skipped++;
}

// ─── Contacts ───────────────────────────────────────────────────────────────

async function pullContacts(
  adapter: CrmProviderAdapter,
  orgId: string,
  conn: IntegrationConnection,
  since: Date,
  state: Counters,
  errors: string[],
): Promise<void> {
  let cursor: string | null = null;
  for (let page = 0; page < 20; page++) {
    const { records, hasMore, cursor: nextCursor } = await retryable(() =>
      adapter.getChangedContacts(since, cursor),
    );
    for (const rec of records) {
      state.read++;
      await reconcileContact(orgId, conn, rec, state);
    }
    if (!hasMore) break;
    cursor = nextCursor ?? null;
    if (!cursor) break;
  }
  void errors;
}

async function reconcileContact(
  orgId: string,
  conn: IntegrationConnection,
  rec: CrmContactRecord,
  state: Counters,
): Promise<void> {
  const [existing] = rec.email
    ? await db.select().from(contacts).where(
        and(eq(contacts.orgId, orgId), eq(contacts.email, rec.email)),
      ).limit(1)
    : rec.externalId
      ? await db.select().from(contacts).where(
          and(eq(contacts.orgId, orgId), eq(contacts.crmExternalId, rec.externalId)),
        ).limit(1)
      : [];

  const companyId = await resolveContactCompany(orgId, rec);

  if (!existing) {
    await db.insert(contacts).values({
      orgId,
      companyId,
      firstName: rec.firstName,
      lastName: rec.lastName,
      email: rec.email,
      phone: rec.phone,
      jobTitle: rec.jobTitle,
      department: rec.department,
      crmExternalId: rec.externalId,
      crmSource: conn.provider,
      lastSyncedAt: new Date(),
      lifecycleState: "created",
    }).onConflictDoNothing();
    state.created++;
    return;
  }

  let wrote = false;
  const deltas: FieldDelta[] = [];
  for (const f of CONTACT_FIELDS) {
    const crm = norm(f.pick(rec));
    const own = norm((existing as unknown as Record<string, unknown>)[f.key] as ScalarValue);
    if (crm == null) continue;
    if (own !== null && own !== crm) {
      if (conn.conflictPolicy === "review") {
        await upsertConflict({
          orgId,
          conn,
          recordType: "contact",
          recordId: existing.id,
          externalId: rec.externalId,
          recordName: `${existing.firstName} ${existing.lastName}`.trim(),
          field: f.key,
          fieldLabel: f.label,
          orionValue: own,
          crmValue: crm,
          crmModifiedAt: rec.modifiedAt,
          state,
        });
        continue;
      }
      if (conn.conflictPolicy === "orion_wins") continue;
    }
    if (own !== crm) {
      deltas.push({ orionField: f.key as never, label: f.label, value: crm });
    }
  }

  if (deltas.length > 0 || companyId !== existing.companyId) {
    const patch: Record<string, unknown> = { lastSyncedAt: new Date() };
    for (const d of deltas) patch[d.orionField as string] = d.value;
    if (companyId !== existing.companyId) patch["companyId"] = companyId;
    await db.update(contacts).set(patch).where(eq(contacts.id, existing.id));
    wrote = true;
  }

  if (wrote) state.updated++;
}

async function resolveContactCompany(
  orgId: string,
  rec: CrmContactRecord,
): Promise<string | null> {
  if (rec.companyExternalId) {
    const [c] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(
        and(eq(companies.orgId, orgId), eq(companies.crmExternalId, rec.companyExternalId)),
      )
      .limit(1);
    if (c) return c.id;
  }
  return null;
}

// ─── Conflict queue (UC-03 A2 / FR-CRM-03) ───────────────────────────────────

interface ConflictInput {
  orgId: string;
  conn: IntegrationConnection;
  recordType: "company" | "contact";
  recordId: string | null;
  externalId: string;
  recordName: string;
  field: string;
  fieldLabel: string;
  orionValue: string;
  crmValue: string;
  crmModifiedAt: Date;
  state: Counters;
}

async function upsertConflict(input: ConflictInput): Promise<void> {
  const { orgId, conn, state } = input;

  // Update any existing row for the same target record + field (reopen).
  const [open] = await db
    .select()
    .from(fieldConflicts)
    .where(
      and(
        eq(fieldConflicts.orgId, orgId),
        eq(fieldConflicts.connectionId, conn.id),
        eq(fieldConflicts.recordType, input.recordType),
        eq(fieldConflicts.field, input.field),
        input.recordId
          ? eq(fieldConflicts.recordId, input.recordId)
          : isNull(fieldConflicts.recordId),
      ),
    )
    .limit(1);

  if (open) {
    await db
      .update(fieldConflicts)
      .set({
        crmValue: input.crmValue,
        crmModifiedAt: input.crmModifiedAt,
        status: "open",
        resolution: null,
        resolvedValue: null,
        resolvedBy: null,
        resolvedAt: null,
      })
      .where(eq(fieldConflicts.id, open.id));
    state.conflicts++;
    return;
  }

  await db.insert(fieldConflicts).values({
    orgId,
    connectionId: conn.id,
    recordType: input.recordType,
    recordId: input.recordId,
    externalId: input.externalId,
    recordName: input.recordName,
    field: input.field,
    fieldLabel: input.fieldLabel,
    orionValue: input.orionValue,
    crmValue: input.crmValue,
    crmModifiedAt: input.crmModifiedAt,
    status: "open",
  });

  state.conflicts++;
  await createNotification({
    orgId,
    userId: conn.createdBy,
    type: "crm_conflict",
    title: `CRM field conflict: ${input.recordName}`,
    body: `${conn.name} changed "${input.fieldLabel}" to "${input.crmValue}" but Orion holds "${input.orionValue}". Resolve it in the Conflict Resolution Center.`,
    suggestedAction: "Review and pick the source of truth",
    priority: "high",
    entityType: input.recordType,
    entityId: input.recordId,
    link: "/settings/integrations?tab=conflicts",
  });
}

// ─── Resolution API (Conflict Resolution Center) ─────────────────────────────

export async function resolveConflict(
  orgId: string,
  conflictId: string,
  resolution: "orion" | "crm" | "custom",
  opts: { value?: string | null; notes?: string | null; userId?: string | null } = {},
): Promise<void> {
  const [c] = await db
    .select()
    .from(fieldConflicts)
    .where(and(eq(fieldConflicts.orgId, orgId), eq(fieldConflicts.id, conflictId)))
    .limit(1);
  if (!c) throw new NotFoundError("Field conflict", conflictId);

  const finalValue =
    resolution === "orion" ? c.orionValue : resolution === "crm" ? c.crmValue : opts.value ?? c.orionValue;

  // Apply the winning value to the Orion record (no-op for orion==current).
  if (c.recordType === "company" && c.recordId) {
    const [rec] = await db.select().from(companies).where(eq(companies.id, c.recordId)).limit(1);
    if (rec) {
      await db
        .update(companies)
        .set({ [c.field]: finalValue, lastSyncedAt: new Date() } as never)
        .where(eq(companies.id, rec.id));
    }
  } else if (c.recordType === "contact" && c.recordId) {
    const [rec] = await db.select().from(contacts).where(eq(contacts.id, c.recordId)).limit(1);
    if (rec) {
      await db
        .update(contacts)
        .set({ [c.field]: finalValue, lastSyncedAt: new Date() } as never)
        .where(eq(contacts.id, rec.id));
    }
  }

  await db
    .update(fieldConflicts)
    .set({
      status: "resolved",
      resolution,
      resolvedValue: finalValue,
      notes: opts.notes ?? null,
      resolvedBy: opts.userId ?? null,
      resolvedAt: new Date(),
    })
    .where(eq(fieldConflicts.id, conflictId));
}

export async function dismissConflict(
  orgId: string,
  conflictId: string,
  opts: { notes?: string | null; userId?: string | null } = {},
): Promise<void> {
  const [c] = await db
    .select()
    .from(fieldConflicts)
    .where(and(eq(fieldConflicts.orgId, orgId), eq(fieldConflicts.id, conflictId)))
    .limit(1);
  if (!c) throw new NotFoundError("Field conflict", conflictId);
  await db
    .update(fieldConflicts)
    .set({
      status: "dismissed",
      notes: opts.notes ?? null,
      resolvedBy: opts.userId ?? null,
      resolvedAt: new Date(),
    })
    .where(eq(fieldConflicts.id, conflictId));
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Retry transient failures (rate-limit/5xx) with backoff (SRS §13.4). */
async function retryable<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!/(429|rate limit|ECONNREFUSED|network|timeout)/i.test(msg)) throw err;
      await new Promise((r) => setTimeout(r, 300 * (i + 1)));
    }
  }
  throw lastErr;
}

async function notifyAdmin(orgId: string, conn: IntegrationConnection, message: string): Promise<void> {
  await createNotification({
    orgId,
    userId: conn.createdBy,
    type: "agent_failure",
    title: `CRM sync failed: ${conn.name}`,
    body: message,
    suggestedAction: "Reconnect the integration or retry the sync",
    priority: "critical",
    entityType: "integration_connection",
    entityId: conn.id,
    link: "/settings/integrations",
  });
}

function summaryMessage(state: Counters, errors: string[]): string {
  if (errors.length > 0) {
    return `Completed with ${errors.length} error${errors.length > 1 ? "s" : ""}: ${errors[0]}`;
  }
  const parts = [
    `${state.read} read`,
    `${state.created} created`,
    `${state.updated} updated`,
  ];
  if (state.conflicts > 0) parts.push(`${state.conflicts} conflicts → review queue`);
  if (state.skipped > 0) parts.push(`${state.skipped} skipped`);
  return parts.join(", ");
}