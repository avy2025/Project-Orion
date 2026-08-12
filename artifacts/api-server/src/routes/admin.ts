/**
 * Admin Routes (PRD §10.13, SRS §5.13 FR-ADM, §14 Security)
 *
 * Org-level administration surfaced to the Admin Center:
 *   - GET  /admin/overview           → usage + health snapshot (FR-ADM-05)
 *   - GET  /admin/users              → users w/ roles + last activity (FR-ADM-01)
 *   - PATCH /admin/users/:id/role    → role change w/ FR-ADM-01 exception guard
 *   - GET/POST /admin/teams          → team management (FR-ADM-02)
 *   - POST /admin/teams/:id/members  → add member
 *   - DELETE /admin/teams/:id/members/:userId → remove member
 *   - GET/PATCH /admin/settings      → org + AI config (FR-ADM-03)
 *   - GET /admin/usage               → AI/integration usage (FR-ADM-05)
 *   - GET /admin/audit-logs          → enriched audit querying (FR-SEC-03)
 *   - GET/POST /admin/blueprints     → config snapshots (FR-ADM-04)
 *   - POST /admin/blueprints/:id/deploy
 *
 * All routes are permission-gated via authorize() (fail-closed, SRS §14.2).
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authorize } from "../middlewares/rbac";
import { ValidationError } from "../middlewares/error-handler";
import {
  listAdminUsers,
  updateUserRole,
  listAdminTeams,
  createTeam,
  addTeamMember,
  removeTeamMember,
  getOrgSettings,
  updateOrgSettings,
  getUsageOverview,
  queryAuditLogs,
  listBlueprints,
  saveBlueprint,
  deployBlueprint,
} from "../services/admin/service";

const router = Router();

// ─── Overview (FR-ADM-05) ────────────────────────────────────────────────────

router.get(
  "/admin/overview",
  authorize("org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await getUsageOverview(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Users & Roles (FR-ADM-01) ───────────────────────────────────────────────

router.get(
  "/admin/users",
  authorize("users:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await listAdminUsers(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

const roleSchema = z.object({
  role: z.enum([
    "owner",
    "admin",
    "sales_manager",
    "marketing_manager",
    "revops",
    "csm",
    "compliance_officer",
    "ae",
    "sdr",
    "bdr",
    "research_analyst",
    "viewer",
  ]),
});

router.patch(
  "/admin/users/:id/role",
  authorize("users:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = roleSchema.parse(req.body);
      const updated = await updateUserRole(
        req.user!.orgId,
        String(req.params.id),
        parsed.role,
        req.user!.id,
        req.user!.role,
      );
      res.json({
        data: {
          id: updated.id,
          email: updated.email,
          displayName: updated.displayName,
          role: updated.role,
        },
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid role", err.issues));
        return;
      }
      next(err);
    }
  },
);

// ─── Teams (FR-ADM-02) ───────────────────────────────────────────────────────

router.get(
  "/admin/teams",
  authorize("teams:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await listAdminTeams(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

const createTeamSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(1000).optional().nullable(),
});

router.post(
  "/admin/teams",
  authorize("teams:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createTeamSchema.parse(req.body);
      const team = await createTeam(req.user!.orgId, req.user!.id, parsed);
      res.status(201).json({ data: team });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid team", err.issues));
        return;
      }
      next(err);
    }
  },
);

const memberSchema = z.object({ userId: z.string().min(1) });

router.post(
  "/admin/teams/:id/members",
  authorize("teams:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = memberSchema.parse(req.body);
      await addTeamMember(
        req.user!.orgId,
        String(req.params.id),
        parsed.userId,
        req.user!.id,
      );
      res.status(201).json({ data: { ok: true } });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid member", err.issues));
        return;
      }
      next(err);
    }
  },
);

router.delete(
  "/admin/teams/:id/members/:userId",
  authorize("teams:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await removeTeamMember(
        req.user!.orgId,
        String(req.params.id),
        String(req.params.userId),
        req.user!.id,
      );
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

// ─── Organization Settings + AI config (FR-ADM-03) ──────────────────────────

router.get(
  "/admin/settings",
  authorize("org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await getOrgSettings(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

const settingsSchema = z.object({
  name: z.string().min(1).max(240).optional(),
  logoUrl: z.string().nullable().optional(),
  maxUsers: z.number().int().min(1).max(100000).optional(),
  aiConfig: z
    .object({
      enabledAgents: z.array(z.string()).max(40).optional(),
      autoSendPolicy: z.enum(["manual", "low_risk_auto", "full_auto"]).optional(),
      autoApproveKnowledgeCategories: z.array(z.string()).max(40).optional(),
    })
    .optional(),
});

router.patch(
  "/admin/settings",
  authorize("ai:configure", "org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = settingsSchema.parse(req.body);
      const settings = await updateOrgSettings(
        req.user!.orgId,
        req.user!.id,
        parsed,
      );
      res.json({ data: settings });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid settings", err.issues));
        return;
      }
      next(err);
    }
  },
);

// ─── Usage (FR-ADM-05) ───────────────────────────────────────────────────────

router.get(
  "/admin/usage",
  authorize("analytics:view_org", "org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await getUsageOverview(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Audit log querying (FR-SEC-03) ─────────────────────────────────────────

router.get(
  "/admin/audit-logs",
  authorize("audit:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = req.query;
      const result = await queryAuditLogs(req.user!.orgId, {
        limit: Number(q.limit) || 50,
        offset: Number(q.offset) || 0,
        resourceType: typeof q.resource_type === "string" ? q.resource_type : undefined,
        action: typeof q.action === "string" ? q.action : undefined,
        actorId: typeof q.actor_id === "string" ? q.actor_id : undefined,
        actorType: typeof q.actor_type === "string" ? q.actor_type : undefined,
        from: typeof q.from === "string" ? q.from : undefined,
        to: typeof q.to === "string" ? q.to : undefined,
        search: typeof q.search === "string" ? q.search : undefined,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

// ─── Blueprints (FR-ADM-04) ─────────────────────────────────────────────────

router.get(
  "/admin/blueprints",
  authorize("org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await listBlueprints(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

const blueprintSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(2000).optional().nullable(),
});

router.post(
  "/admin/blueprints",
  authorize("org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = blueprintSchema.parse(req.body);
      const bp = await saveBlueprint(req.user!.orgId, req.user!.id, parsed);
      res.status(201).json({ data: bp });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid blueprint", err.issues));
        return;
      }
      next(err);
    }
  },
);

router.post(
  "/admin/blueprints/:id/deploy",
  authorize("org:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await deployBlueprint(
        req.user!.orgId,
        String(req.params.id),
        req.user!.id,
      );
      res.json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

export default router;