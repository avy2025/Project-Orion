/**
 * Audit Logs Route (FR-SEC-03)
 *
 * Querying tamper-evident audit history. Scoped to compliance_officer & admin roles.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, and, desc, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { auditLogs } from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";

const router = Router();

router.get(
  "/audit-logs",
  authorize("audit:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const offset = Number(req.query.offset) || 0;
      const resourceType = req.query.resource_type as string | undefined;
      const action = req.query.action as any;

      const conditions = [eq(auditLogs.orgId, orgId)];

      if (resourceType) conditions.push(eq(auditLogs.resourceType, resourceType));
      if (action) conditions.push(eq(auditLogs.action, action));

      const [data, countResult] = await Promise.all([
        db
          .select()
          .from(auditLogs)
          .where(and(...conditions))
          .orderBy(desc(auditLogs.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(auditLogs)
          .where(and(...conditions)),
      ]);

      res.json({
        data,
        pagination: {
          total: Number(countResult[0].count),
          limit,
          offset,
          hasMore: offset + limit < Number(countResult[0].count),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
