/**
 * Analytics & Executive Dashboard Routes (PRD §10.11, SRS §5.11 FR-ANA)
 *
 * Serves the aggregation computed from Orion's persisted data (companies,
 * campaigns, outreach messages, knowledge facts, evidence, timeline events).
 * Every metric is derived from real rows — no mock data — with documented
 * account-level mapping until CRM sync lands in Phase 8.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { authorize } from "../middlewares/rbac";
import { getDashboardOverview } from "../services/analytics/service";

const router = Router();

router.get(
  "/analytics/dashboard",
  authorize("analytics:view_own"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const overview = await getDashboardOverview(req.user!.orgId);
      res.json({ data: overview });
    } catch (err) {
      next(err);
    }
  },
);

export default router;