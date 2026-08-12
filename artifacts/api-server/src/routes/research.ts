/**
 * Research Center Routes (PRD §10.3, SRS §5.3 FR-RC, UC-01)
 *
 * Endpoints for the Research Center: initiate a research investigation,
 * poll live session status/progress, list past sessions (Research History),
 * and approve/reject a synthesized finding into the Knowledge Repository.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authorize } from "../middlewares/rbac";
import { ValidationError, NotFoundError } from "../middlewares/error-handler";
import { writeAudit, actorFromRequest } from "../services/audit/service";
import {
  createAndRun,
  getSession,
  listSessions,
  approveFinding,
  rejectFinding,
} from "../services/research-agent";
import { RESEARCH_PLANS } from "../services/research-agent";
import type { IdFindingRequest } from "../lib/http";

const router = Router();

// ─── Create & start a research session (FR-RC-01) ────────────────────────────

const createSessionSchema = z.object({
  planType: z.enum([
    "sales_discovery",
    "competitor_analysis",
    "investment_due_diligence",
    "partnership_evaluation",
    "custom",
  ]),
  title: z.string().min(1).max(240),
  objective: z.string().min(1).max(1000),
  query: z.string().max(2000).optional().nullable(),
  companyId: z.string().optional().nullable(),
  companyName: z.string().optional().nullable(),
});

router.post(
  "/research/sessions",
  authorize("research:initiate"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createSessionSchema.parse(req.body);
const session = await createAndRun({
        orgId: req.user!.orgId,
        userId: req.user!.id,
        planType: parsed.planType,
        title: parsed.title,
        objective: parsed.objective,
        query: parsed.query ?? null,
        companyId: parsed.companyId ?? null,
        companyName: parsed.companyName ?? null,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "create",
        resourceType: "research_session",
        resourceId: session.id,
        summary: `Started research session: ${session.title}`,
        details: { planType: parsed.planType },
      });
      res.status(201).json({ data: session });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid research request", err.issues));
        return;
      }
      next(err);
    }
  },
);

// ─── List research sessions (Research History) ───────────────────────────────

router.get(
  "/research/sessions",
  authorize("research:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const items = await listSessions(orgId);
      res.json({
        data: items,
        pagination: { total: items.length, limit: items.length, offset: 0, hasMore: false },
        availablePlans: Object.values(RESEARCH_PLANS).map((p) => ({
          type: p.type,
          label: p.label,
          objective: p.objective,
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Get a single session (live polling) ─────────────────────────────────────

router.get(
  "/research/sessions/:id",
  authorize("research:view"),
  async (req: IdFindingRequest, res: Response, next: NextFunction) => {
    try {
      const session = await getSession(req.user!.orgId, req.params.id);
      if (!session) {
        throw new NotFoundError("ResearchSession", req.params.id);
      }
      res.json({ data: session });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Approve a finding → Knowledge Repository approval (UC-01) ───────────────

router.post(
  "/research/sessions/:id/findings/:findingId/approve",
  authorize("knowledge:approve"),
  async (req: IdFindingRequest, res: Response, next: NextFunction) => {
    try {
      const { id, findingId } = req.params;
      const finding = await approveFinding(
        req.user!.orgId,
        id,
        findingId,
        req.user!.id,
      );
      if (!finding) {
        throw new NotFoundError("ResearchFinding", findingId);
      }
      res.json({ data: finding });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Reject a finding → archive its fact (FR-KR-03 exception) ────────────────

router.post(
  "/research/sessions/:id/findings/:findingId/reject",
  authorize("knowledge:approve"),
  async (req: IdFindingRequest, res: Response, next: NextFunction) => {
    try {
      const { id, findingId } = req.params;
      const finding = await rejectFinding(req.user!.orgId, id, findingId);
      if (!finding) {
        throw new NotFoundError("ResearchFinding", findingId);
      }
      res.json({ data: finding });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
