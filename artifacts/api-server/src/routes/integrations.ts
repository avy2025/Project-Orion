/**
 * Integrations Routes (PRD §10.8, SRS §5.8 FR-CRM / UC-03)
 *
 * Connection management (list/create/update/archive/connect), OAuth helper for
 * HubSpot, on-demand sync trigger, the Integration Health surface (sync log +
 * health aggregation), and the Conflict Resolution Center queue (open/resolve/
 * dismiss). A dev-only mock mutation endpoint powers sandbox + E2E conflict
 * scenarios against the built-in mock CRM provider.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { eq, and, desc, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  integrationConnections,
  integrationSyncs,
  fieldConflicts,
} from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";
import { ValidationError, NotFoundError } from "../middlewares/error-handler";
import { writeAudit, actorFromRequest } from "../services/audit/service";
import {
  createConnection,
  listConnections,
  getConnection,
  updateConnection,
  archiveConnection,
  sanitizeConnection,
  oauthStartUrl,
  exchangeHubSpotCode,
  HUBSPOT_CLIENT_ID,
} from "../services/integrations/connections";
import {
  runSync,
  resolveConflict,
  dismissConflict,
} from "../services/integrations/engine";
import { mutateMockRecord, resetMockPortalFor } from "../services/integrations";

const router = Router();

const createConnectionSchema = z.object({
  name: z.string().min(1).max(120),
  provider: z.enum(["hubspot"]).optional().default("hubspot"),
  authType: z.enum(["oauth2", "mock"]).optional().default("mock"),
  hubUrl: z.string().url().optional().nullable(),
  syncMode: z.enum(["manual", "scheduled"]).optional(),
  syncIntervalMinutes: z.number().int().min(1).max(1440).optional(),
  syncDirection: z.enum(["inbound", "outbound", "bidirectional"]).optional(),
  conflictPolicy: z.enum(["review", "crm_wins", "orion_wins"]).optional(),
});

const updateConnectionSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  status: z.enum(["connected", "error", "disabled"]).optional(),
  syncMode: z.enum(["manual", "scheduled"]).optional(),
  syncIntervalMinutes: z.number().int().min(1).max(1440).optional(),
  syncDirection: z.enum(["inbound", "outbound", "bidirectional"]).optional(),
  conflictPolicy: z.enum(["review", "crm_wins", "orion_wins"]).optional(),
  hubUrl: z.string().url().optional().nullable(),
});

// ─── List / health ──────────────────────────────────────────────────────────

router.get(
  "/integrations",
  authorize("integrations:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const conns = await listConnections(req.user!.orgId);
      res.json({
        data: conns.map(sanitizeConnection),
        health: await computeHealth(req.user!.orgId),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/integrations/health",
  authorize("integrations:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await computeHealth(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

// ─── OAuth helpers (FR-CRM-01) ──────────────────────────────────────────────

router.post(
  "/integrations/hubspot/auth-start",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = oauthStartUrl(`orion-${req.user!.orgId}`);

      if (!result.ok) {
        res.status(409).json({
          error: {
            code: "OAUTH_NOT_CONFIGURED",
            message: `OAuth is not configured. Set ${result.missingEnv} in the server environment, or connect using a mock sandbox instead.`,
          },
        });
        return;
      }
      res.json({ data: { url: result.url } });
    } catch (err) {
      next(err);
    }
  },
);

const oauthCallbackSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
});

router.post(
  "/integrations/hubspot/callback",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = oauthCallbackSchema.parse(req.body);
      const tokens = await exchangeHubSpotCode(parsed.code);
      const conn = await createConnection({
        orgId: req.user!.orgId,
        userId: req.user!.id,
        name: parsed.name ?? "HubSpot — production portal",
        provider: "hubspot",
        authType: "oauth2",
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        tokenExpiresAt: tokens.expiresAt,
        accountEmail: tokens.accountEmail,
        hubUrl: tokens.hubUrl,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "create",
        resourceType: "integration_connection",
        resourceId: conn.id,
        summary: `Connected ${parsed.name ?? "HubSpot"} via OAuth`,
        critical: true,
      });
      res.status(201).json({ data: sanitizeConnection(conn) });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid OAuth callback", err.issues));
      else next(err);
    }
  },
);

// ─── Create connection ──────────────────────────────────────────────────────

router.post(
  "/integrations",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createConnectionSchema.parse(req.body);
      const conn = await createConnection({
        orgId: req.user!.orgId,
        userId: req.user!.id,
        name: parsed.name,
        provider: parsed.provider,
        authType: parsed.authType,
        hubUrl: parsed.hubUrl ?? null,
        syncMode: parsed.syncMode,
        syncIntervalMinutes: parsed.syncIntervalMinutes,
        syncDirection: parsed.syncDirection,
        conflictPolicy: parsed.conflictPolicy,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "create",
        resourceType: "integration_connection",
        resourceId: conn.id,
        summary: `Created integration connection: ${parsed.name}`,
        details: { provider: parsed.provider, authType: parsed.authType },
        critical: true,
      });
      res.status(201).json({ data: sanitizeConnection(conn) });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid integration connection", err.issues));
      else next(err);
    }
  },
);

// ─── Per-connection actions ─────────────────────────────────────────────────

router.patch(
  "/integrations/:id",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateConnectionSchema.parse(req.body);
      const conn = await updateConnection(req.user!.orgId, String(req.params.id), parsed);
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "update",
        resourceType: "integration_connection",
        resourceId: conn.id,
        summary: `Updated integration connection: ${conn.name}`,
        details: parsed,
        critical: true,
      });
      res.json({ data: sanitizeConnection(conn) });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid connection update", err.issues));
      else next(err);
    }
  },
);

router.delete(
  "/integrations/:id",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await archiveConnection(req.user!.orgId, String(req.params.id));
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "archive",
        resourceType: "integration_connection",
        resourceId: String(req.params.id),
        summary: "Archived integration connection",
        critical: true,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/integrations/:id/sync",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await runSync(req.user!.orgId, String(req.params.id), "manual");
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "sync",
        resourceType: "integration_sync",
        resourceId: result.sync.id,
        summary: `Manual sync ${result.sync.status}: read ${result.sync.recordsRead}, created ${result.sync.recordsCreated}, updated ${result.sync.recordsUpdated}, conflicts ${result.sync.conflictsDetected}`,
        details: {
          connectionId: String(req.params.id),
          status: result.sync.status,
          recordsRead: result.sync.recordsRead,
          recordsCreated: result.sync.recordsCreated,
          recordsUpdated: result.sync.recordsUpdated,
          conflictsDetected: result.sync.conflictsDetected,
        },
        critical: true,
      });
      res.json({ data: result.sync });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/integrations/:id/syncs",
  authorize("integrations:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await getConnection(req.user!.orgId, String(req.params.id));
      const rows = await db
        .select()
        .from(integrationSyncs)
        .where(
          and(
            eq(integrationSyncs.orgId, req.user!.orgId),
            eq(integrationSyncs.connectionId, String(req.params.id)),
          ),
        )
        .orderBy(desc(integrationSyncs.createdAt))
        .limit(25);
      res.json({ data: rows });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Conflict Resolution Center (UC-03 A2 / FR-CRM-03) ──────────────────────

router.get(
  "/integrations/conflicts",
  authorize("integrations:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const status = typeof req.query.status === "string" ? req.query.status : undefined;
      const conditions = [eq(fieldConflicts.orgId, req.user!.orgId)];
      if (status) conditions.push(eq(fieldConflicts.status, status));

      const rows = await db
        .select({
          conflict: fieldConflicts,
          connection: integrationConnections,
        })
        .from(fieldConflicts)
        .innerJoin(
          integrationConnections,
          eq(integrationConnections.id, fieldConflicts.connectionId),
        )
        .where(and(...conditions))
        .orderBy(desc(fieldConflicts.createdAt))
        .limit(100);

      res.json({
        data: rows.map((r) => ({
          ...r.conflict,
          connectionName: r.connection.name,
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

const resolveSchema = z.object({
  resolution: z.enum(["orion", "crm", "custom"]),
  value: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

router.post(
  "/integrations/conflicts/:id/resolve",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = resolveSchema.parse(req.body);
      await resolveConflict(req.user!.orgId, String(req.params.id), parsed.resolution, {
        value: parsed.value ?? null,
        notes: parsed.notes ?? null,
        userId: req.user!.id,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "update",
        resourceType: "field_conflict",
        resourceId: String(req.params.id),
        summary: `Resolved field conflict (winner: ${parsed.resolution})`,
        details: parsed,
        critical: true,
      });
      res.json({ data: { ok: true } });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid resolution", err.issues));
      else next(err);
    }
  },
);

const dismissSchema = z.object({
  notes: z.string().max(1000).nullable().optional(),
});

router.post(
  "/integrations/conflicts/:id/dismiss",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = dismissSchema.parse(req.body);
      await dismissConflict(req.user!.orgId, String(req.params.id), {
        notes: parsed.notes ?? null,
        userId: req.user!.id,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "update",
        resourceType: "field_conflict",
        resourceId: String(req.params.id),
        summary: "Dismissed field conflict",
        details: parsed,
        critical: true,
      });
      res.json({ data: { ok: true } });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid dismissal", err.issues));
      else next(err);
    }
  },
);

// ─── Mock provider dev surface (sandbox + E2E only) ─────────────────────────

const mockMutateSchema = z.object({
  recordType: z.enum(["company", "contact"]),
  externalId: z.string().min(1),
  field: z.string().min(1),
  value: z.union([z.string(), z.number(), z.null()]),
});

const isDev = process.env.NODE_ENV !== "production";

router.post(
  "/integrations/mock/:id/mutate",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!isDev) {
        res.status(403).json({ error: { code: "NOT_AVAILABLE", message: "Mock sandbox is dev-only" } });
        return;
      }
      const conn = await getConnection(req.user!.orgId, String(req.params.id));
      if (conn.authType !== "mock") {
        res.status(400).json({ error: { code: "NOT_MOCK", message: "Connection is not a mock sandbox" } });
        return;
      }
      const parsed = mockMutateSchema.parse(req.body);
      const ok = mutateMockRecord(conn.id, parsed);
      if (!ok) throw new NotFoundError("Mock CRM record", parsed.externalId);
      res.json({ data: { ok: true } });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid mock mutation", err.issues));
      else next(err);
    }
  },
);

router.post(
  "/integrations/mock/:id/reset",
  authorize("integrations:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!isDev) {
        res.status(403).json({ error: { code: "NOT_AVAILABLE", message: "Mock sandbox is dev-only" } });
        return;
      }
      const conn = await getConnection(req.user!.orgId, String(req.params.id));
      if (conn.authType !== "mock") {
        res.status(400).json({ error: { code: "NOT_MOCK", message: "Connection is not a mock sandbox" } });
        return;
      }
      resetMockPortalFor(conn);
      res.json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Health aggregation ─────────────────────────────────────────────────────

async function computeHealth(orgId: string) {
  const [conns, syncAgg, openConflicts] = await Promise.all([
    listConnections(orgId),
    db
      .select({
        status: integrationSyncs.status,
        n: sql<number>`count(*)`,
      })
      .from(integrationSyncs)
      .where(eq(integrationSyncs.orgId, orgId))
      .groupBy(integrationSyncs.status),
    db
      .select({ n: sql<number>`count(*)` })
      .from(fieldConflicts)
      .where(
        and(eq(fieldConflicts.orgId, orgId), eq(fieldConflicts.status, "open")),
      ),
  ]);

  const [lastSync] = await db
    .select()
    .from(integrationSyncs)
    .where(eq(integrationSyncs.orgId, orgId))
    .orderBy(desc(integrationSyncs.createdAt))
    .limit(1);

  const statusCounts: Record<string, number> = { connected: 0, pending: 0, error: 0, disabled: 0 };
  for (const c of conns) statusCounts[c.status] = (statusCounts[c.status] ?? 0) + 1;

  const syncByStatus: Record<string, number> = {};
  for (const s of syncAgg) syncByStatus[s.status] = Number(s.n);

  return {
    connections: statusCounts,
    totalConnections: conns.length,
    totalSyncs: Object.values(syncByStatus).reduce((a, b) => a + b, 0),
    syncsByStatus: syncByStatus,
    openConflicts: Number(openConflicts[0]?.n ?? 0),
    lastSync: lastSync
      ? {
          id: lastSync.id,
          status: lastSync.status,
          message: lastSync.message,
          recordsRead: lastSync.recordsRead,
          recordsCreated: lastSync.recordsCreated,
          recordsUpdated: lastSync.recordsUpdated,
          conflictsDetected: lastSync.conflictsDetected,
          createdAt: lastSync.createdAt.toISOString(),
        }
      : null,
    needsAttention: statusCounts.error > 0 || Number(openConflicts[0]?.n ?? 0) > 0,
    oauthConfigured: Boolean(HUBSPOT_CLIENT_ID),
  };
}

export default router;