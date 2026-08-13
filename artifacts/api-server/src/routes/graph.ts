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
import { buildGraph, findPath } from "../services/graph-service";

const router = Router();

// ─── Full Graph (FR-RG-01, FR-RG-03) ─────────────────────────────────────────

router.get(
  "/graph",
  authorize("graph:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const graph = await buildGraph(req.user!.orgId, {
        entityId: req.query.entity_id as string | undefined,
        relationshipType: req.query.relationship_type as string | undefined,
        nodeType: req.query.node_type as string | undefined,
      });
      res.json({ data: graph });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Multi-hop Discovery (FR-RG-02) ──────────────────────────────────────────

router.get(
  "/graph/path",
  authorize("graph:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const start = req.query.start as string;
      const end = req.query.end as string;
      const maxHops = Number(req.query.max_hops) || 3;
      if (!start || !end) {
        res.status(400).json({
          error: { code: "MISSING_PARAMS", message: "start and end are required" },
        });
        return;
      }
      const path = await findPath(req.user!.orgId, start, end, maxHops);
      if (!path) {
        res.status(404).json({
          error: {
            code: "PATH_NOT_FOUND",
            message: "No path found within the hop limit (FR-RG-02).",
          },
        });
        return;
      }
      res.json({ data: path });
    } catch (err) {
      next(err);
    }
  },
);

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
