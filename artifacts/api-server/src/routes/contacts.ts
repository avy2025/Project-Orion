/**
 * Contacts Routes — CRUD for contact entities
 *
 * Contacts are master data (SRS §12.3) linked to companies.
 * All routes are org-scoped with RBAC enforcement.
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, and, isNull, ilike, desc, asc, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  contacts,
  insertContactSchema,
  auditLogs,
} from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";
import { NotFoundError, ValidationError } from "../middlewares/error-handler";
import type { IdRequest } from "../lib/http";

const router = Router();

// ─── List Contacts ──────────────────────────────────────────────────────────

router.get(
  "/contacts",
  authorize("contacts:read"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const limit = Math.min(Number(req.query.limit) || 25, 100);
      const offset = Number(req.query.offset) || 0;
      const search = req.query.search as string | undefined;
      const companyId = req.query.company_id as string | undefined;

      const conditions = [
        eq(contacts.orgId, orgId),
        isNull(contacts.archivedAt),
      ];

      if (search) {
        conditions.push(
          ilike(contacts.firstName, `%${search}%`),
        );
      }
      if (companyId) {
        conditions.push(eq(contacts.companyId, companyId));
      }

      const [data, countResult] = await Promise.all([
        db
          .select()
          .from(contacts)
          .where(and(...conditions))
          .orderBy(desc(contacts.updatedAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(contacts)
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

// ─── Get Contact by ID ─────────────────────────────────────────────────────

router.get(
  "/contacts/:id",
  authorize("contacts:read"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const [contact] = await db
        .select()
        .from(contacts)
        .where(
          and(
            eq(contacts.id, req.params.id),
            eq(contacts.orgId, orgId),
            isNull(contacts.archivedAt),
          ),
        )
        .limit(1);

      if (!contact) {
        throw new NotFoundError("Contact", req.params.id);
      }

      res.json({ data: contact });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Create Contact ─────────────────────────────────────────────────────────

router.post(
  "/contacts",
  authorize("contacts:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const parsed = insertContactSchema.parse({ ...req.body, orgId });

      const [contact] = await db.insert(contacts).values(parsed).returning();

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        actorIp: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "",
        action: "create",
        resourceType: "contact",
        resourceId: contact.id,
        summary: `Created contact: ${contact.firstName} ${contact.lastName}`,
      });

      res.status(201).json({ data: contact });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Update Contact ─────────────────────────────────────────────────────────

router.patch(
  "/contacts/:id",
  authorize("contacts:update"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;

      const [existing] = await db
        .select()
        .from(contacts)
        .where(
          and(
            eq(contacts.id, req.params.id),
            eq(contacts.orgId, orgId),
            isNull(contacts.archivedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Contact", req.params.id);
      }

      if (req.body.version !== undefined && req.body.version !== existing.version) {
        throw new ValidationError("Version conflict. Please refresh and try again.", {
          currentVersion: existing.version,
          yourVersion: req.body.version,
        });
      }

      const { version: _v, id: _id, orgId: _o, ...updateFields } = req.body;

      const [updated] = await db
        .update(contacts)
        .set({
          ...updateFields,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(contacts.id, req.params.id), eq(contacts.orgId, orgId)))
        .returning();

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        actorIp: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "",
        action: "update",
        resourceType: "contact",
        resourceId: updated.id,
        summary: `Updated contact: ${updated.firstName} ${updated.lastName}`,
        previousState: existing,
        details: updateFields,
      });

      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Archive Contact ────────────────────────────────────────────────────────

router.delete(
  "/contacts/:id",
  authorize("contacts:archive"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;

      const [existing] = await db
        .select()
        .from(contacts)
        .where(
          and(
            eq(contacts.id, req.params.id),
            eq(contacts.orgId, orgId),
            isNull(contacts.archivedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Contact", req.params.id);
      }

      await db
        .update(contacts)
        .set({ archivedAt: new Date(), lifecycleState: "archived", updatedAt: new Date() })
        .where(and(eq(contacts.id, req.params.id), eq(contacts.orgId, orgId)));

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        actorIp: (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "",
        action: "archive",
        resourceType: "contact",
        resourceId: req.params.id,
        summary: `Archived contact: ${existing.firstName} ${existing.lastName}`,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

export default router;
