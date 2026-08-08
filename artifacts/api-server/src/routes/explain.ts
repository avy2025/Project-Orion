/**
 * Explainable AI "Why?" Routes (PRD §10.10, SRS §5.10 FR-XAI-01, UC-04)
 *
 * One generic endpoint resolves the explanation payload for ANY AI-generated
 * object (finding, summary, insight, recommendation, prediction, action) so
 * every page shares the same "Why?" experience. The business rule — no
 * recommendation without an explanation payload is ever surfaced — is
 * satisfied at generation time by the orchestration layer persisting an
 * Explanation row; this route resolves the persisted payload for the UI.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { authorize } from "../middlewares/rbac";
import { NotFoundError } from "../middlewares/error-handler";
import { getExplanation } from "../services/explainability";
import type { ExplainTargetRequest } from "../lib/http";

const router = Router();

// ─── GET /explain/:targetType/:targetId ──────────────────────────────────────

router.get(
  "/explain/:targetType/:targetId",
  authorize("explainability:view"),
  async (req: ExplainTargetRequest, res: Response, next: NextFunction) => {
    try {
      const { targetType, targetId } = req.params;
      const payload = await getExplanation(req.user!.orgId, targetType, targetId);
      if (!payload) {
        throw new NotFoundError("Explanation", `${targetType}:${targetId}`);
      }
      res.json({ data: payload });
    } catch (err) {
      next(err);
    }
  },
);

export default router;