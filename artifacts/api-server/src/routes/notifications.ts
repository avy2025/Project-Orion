/**
 * Notification Center Routes (PRD §10.12, SRS §5.12 FR-NOT)
 *
 *   - GET    /api/notifications            → feed (optionally unreadOnly)
 *   - POST   /api/notifications/read-all   → mark every scoped notification read
 *   - POST   /api/notifications/:id/read   → mark a single notification read
 *
 * The user's own notifications are scoped by userId; org-wide notifications
 * (userId = null) are always part of the feed (FR-NOT-01).
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { authorize } from "../middlewares/rbac";
import type { IdRequest } from "../lib/http";
import { writeAudit, actorFromRequest } from "../services/audit/service";
import {
  listNotifications,
  markRead,
  markAllRead,
} from "../services/notifications/service";

const router = Router();

router.get(
  "/notifications",
  authorize("notifications:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const unreadOnly = req.query.unreadOnly === "true";
      const limit = Math.min(Number(req.query.limit) || 50, 100);
      const offset = Number(req.query.offset) || 0;
      const feed = await listNotifications(
        req.user!.orgId,
        req.user!.id,
        { unreadOnly, limit, offset },
      );
      res.json({
        data: feed.data,
        unread: feed.unread,
        pagination: {
          total: feed.total,
          limit,
          offset,
          hasMore: offset + limit < feed.total,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/notifications/read-all",
  authorize("notifications:update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await markAllRead(req.user!.orgId, req.user!.id);
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "update",
        resourceType: "notification",
        resourceId: req.user!.id,
        summary: `Marked ${result.updated} notifications as read`,
        details: { updated: result.updated },
      });
      res.json({ data: result });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/notifications/:id/read",
  authorize("notifications:update"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const notification = await markRead(
        req.user!.orgId,
        req.params.id,
        req.user!.id,
      );
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "update",
        resourceType: "notification",
        resourceId: notification.id,
        summary: `Marked notification read: ${notification.title}`,
      });
      res.json({ data: notification });
    } catch (err) {
      next(err);
    }
  },
);

export default router;