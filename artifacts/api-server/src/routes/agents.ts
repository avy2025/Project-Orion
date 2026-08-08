/**
 * Multi-Agent Orchestration Routes (PRD §10.7, SRS §5.7 FR-ORC, UC-04)
 *
 * Agent Fleet dashboard: lists the registered agents with live status/runtime
 * metrics and the structured AgentTask queue. GET /agents ensures the built-in
 * fleet exists for the org first, so the dashboard is never empty.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authorize } from "../middlewares/rbac";
import {
  ensureAgentsForOrg,
  listAgents,
  listAgentTasks,
} from "../services/agents/store";

const router = Router();

// ─── Agent Fleet (FR-ORC-01) ─────────────────────────────────────────────────

router.get(
  "/agents",
  authorize("agents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      await ensureAgentsForOrg(orgId);
      const items = await listAgents(orgId);
      res.json({
        data: items,
        pagination: { total: items.length, limit: items.length, offset: 0, hasMore: false },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Structured AgentTask queue (FR-ORC-01) ───────────────────────────────────────

const listTasksQuery = z.object({
  status: z.string().optional(),
  correlationId: z.string().optional(),
});

router.get(
  "/agent-tasks",
  authorize("agents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const parsed = listTasksQuery.parse(req.query);
      const items = await listAgentTasks(orgId, parsed.status, parsed.correlationId);
      res.json({
        data: items,
        pagination: { total: items.length, limit: items.length, offset: 0, hasMore: false },
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(err);
        return;
      }
      next(err);
    }
  },
);

export default router;