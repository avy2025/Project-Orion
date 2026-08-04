/**
 * Relationship Graph Routes (FR-RG-01, FR-RG-03)
 *
 * Graph visualization endpoints and edge CRUD operations.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, and, isNull, or } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  relationshipEdges,
  insertRelationshipEdgeSchema,
  auditLogs,
} from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";
import { NotFoundError } from "../middlewares/error-handler";

const router = Router();

// ─── Query Relationship Edges for an Entity ──────────────────────────────────

router.get(
  "/graph/edges",
  authorize("graph:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const entityId = req.query.entity_id as string | undefined;

      const conditions = [
        eq(relationshipEdges.orgId, orgId),
        isNull(relationshipEdges.archivedAt),
      ];

      if (entityId) {
        conditions.push(
          or(
            eq(relationshipEdges.sourceId, entityId),
            eq(relationshipEdges.targetId, entityId),
          )!,
        );
      }

      const data = await db
        .select()
        .from(relationshipEdges)
        .where(and(...conditions));

      res.json({ data });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Create Edge ─────────────────────────────────────────────────────────────

router.post(
  "/graph/edges",
  authorize("graph:edit"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const parsed = insertRelationshipEdgeSchema.parse({ ...req.body, orgId });

      const [edge] = await db.insert(relationshipEdges).values(parsed).returning();

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        action: "create",
        resourceType: "relationship_edge",
        resourceId: edge.id,
        summary: `Created relationship edge: ${edge.relationshipType}`,
      });

      res.status(201).json({ data: edge });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
