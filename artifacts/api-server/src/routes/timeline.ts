/**
 * Timeline Events Routes (FR-OT-01)
 *
 * Chronological, append-only record of events per entity.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, and, asc, desc, gte, lte, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  timelineEvents,
  insertTimelineEventSchema,
  auditLogs,
} from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";

const router = Router();

router.get(
  "/timeline/events",
  authorize("timeline:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const offset = Number(req.query.offset) || 0;
      const subjectType = req.query.subject_type as string | undefined;
      const subjectId = req.query.subject_id as string | undefined;
      const category = req.query.category as any;
      const dateFrom = req.query.date_from as string | undefined;
      const dateTo = req.query.date_to as string | undefined;
      const sortBy = (req.query.sort_by as string) || "date";
      const order = (req.query.order as string) || "desc";

      const conditions = [eq(timelineEvents.orgId, orgId)];

      if (subjectType) conditions.push(eq(timelineEvents.subjectType, subjectType));
      if (subjectId) conditions.push(eq(timelineEvents.subjectId, subjectId));
      if (category) conditions.push(eq(timelineEvents.category, category));
      if (dateFrom && !Number.isNaN(new Date(dateFrom).getTime())) {
        conditions.push(gte(timelineEvents.eventDate, new Date(dateFrom)));
      }
      if (dateTo && !Number.isNaN(new Date(dateTo).getTime())) {
        conditions.push(lte(timelineEvents.eventDate, new Date(dateTo)));
      }

      const orderColumn =
        sortBy === "confidence"
          ? timelineEvents.confidenceScore
          : timelineEvents.eventDate;
      const sortOrder =
        order === "asc" ? asc(orderColumn) : desc(orderColumn);

      const [data, countResult] = await Promise.all([
        db
          .select()
          .from(timelineEvents)
          .where(and(...conditions))
          .orderBy(sortOrder)
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(timelineEvents)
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

router.post(
  "/timeline/events",
  authorize("timeline:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const parsed = insertTimelineEventSchema.parse({
        ...req.body,
        orgId,
        discoveredBy: req.body.discoveredBy || req.user!.displayName,
      });

      const [event] = await db.insert(timelineEvents).values(parsed).returning();

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        action: "create",
        resourceType: "timeline_event",
        resourceId: event.id,
        summary: `Added timeline event: ${event.title}`,
      });

      res.status(201).json({ data: event });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
