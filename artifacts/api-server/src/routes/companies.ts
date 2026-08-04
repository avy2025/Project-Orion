/**
 * Companies Routes — CRUD for "Digital Twin" entities (FR-CI-01)
 *
 * All routes are org-scoped: the orgId comes from the authenticated user's context.
 * Pagination follows SRS §18.4 (cursor-based with limit).
 * Filtering follows SRS §18.5.
 * Every mutation creates an audit log entry (SRS §14.7).
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, and, isNull, ilike, desc, asc, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  companies,
  insertCompanySchema,
  auditLogs,
} from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";
import {
  NotFoundError,
  ValidationError,
} from "../middlewares/error-handler";
import type { IdRequest } from "../lib/http";
import {
  getCompanyProfile,
  type CompanyProfile,
} from "../services/company-profile";

const router = Router();

// ─── List Companies (paginated, filterable) ─────────────────────────────────

router.get(
  "/companies",
  authorize("companies:read"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const limit = Math.min(Number(req.query.limit) || 25, 100);
      const offset = Number(req.query.offset) || 0;
      const search = req.query.search as string | undefined;
      const industry = req.query.industry as string | undefined;
      const sortBy = (req.query.sort_by as string) || "updatedAt";
      const sortDir = req.query.sort_dir === "asc" ? asc : desc;

      const conditions = [
        eq(companies.orgId, orgId),
        isNull(companies.archivedAt), // soft-delete filter
      ];

      if (search) {
        conditions.push(ilike(companies.name, `%${search}%`));
      }
      if (industry) {
        conditions.push(eq(companies.industry, industry));
      }

      const [data, countResult] = await Promise.all([
        db
          .select()
          .from(companies)
          .where(and(...conditions))
          .orderBy(
            sortDir(
              sortBy === "name"
                ? companies.name
                : sortBy === "healthScore"
                  ? companies.healthScore
                  : companies.updatedAt,
            ),
          )
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(companies)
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

// ─── Get Company by ID ──────────────────────────────────────────────────────

router.get(
  "/companies/:id",
  authorize("companies:read"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const [company] = await db
        .select()
        .from(companies)
        .where(
          and(
            eq(companies.id, req.params.id),
            eq(companies.orgId, orgId),
            isNull(companies.archivedAt),
          ),
        )
        .limit(1);

      if (!company) {
        throw new NotFoundError("Company", req.params.id);
      }

      res.json({ data: company });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Get Company Profile (aggregated Digital Twin — FR-CI-01, FR-CI-02) ──────

router.get(
  "/companies/:id/profile",
  authorize("companies:read"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const profile: CompanyProfile = await getCompanyProfile(orgId, req.params.id);
      res.json({ data: profile });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Create Company ─────────────────────────────────────────────────────────

router.post(
  "/companies",
  authorize("companies:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const parsed = insertCompanySchema.parse({
        ...req.body,
        orgId,
      });

      const [company] = await db
        .insert(companies)
        .values(parsed)
        .returning();

      // Audit log (FR-SEC-03)
      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        actorIp:
          (req.headers["x-forwarded-for"] as string) ||
          req.socket.remoteAddress ||
          "",
        action: "create",
        resourceType: "company",
        resourceId: company.id,
        summary: `Created company: ${company.name}`,
      });

      res.status(201).json({ data: company });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Update Company ─────────────────────────────────────────────────────────

router.patch(
  "/companies/:id",
  authorize("companies:update"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;

      // Fetch current state for audit diff
      const [existing] = await db
        .select()
        .from(companies)
        .where(
          and(
            eq(companies.id, req.params.id),
            eq(companies.orgId, orgId),
            isNull(companies.archivedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Company", req.params.id);
      }

      // Optimistic locking (SRS §12.7)
      if (
        req.body.version !== undefined &&
        req.body.version !== existing.version
      ) {
        throw new ValidationError(
          "Version conflict: the company was modified since you last loaded it. Please refresh and try again.",
          { currentVersion: existing.version, yourVersion: req.body.version },
        );
      }

      const { version: _v, id: _id, orgId: _o, ...updateFields } = req.body;

      const [updated] = await db
        .update(companies)
        .set({
          ...updateFields,
          version: existing.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(companies.id, req.params.id),
            eq(companies.orgId, orgId),
          ),
        )
        .returning();

      // Audit log
      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        actorIp:
          (req.headers["x-forwarded-for"] as string) ||
          req.socket.remoteAddress ||
          "",
        action: "update",
        resourceType: "company",
        resourceId: updated.id,
        summary: `Updated company: ${updated.name}`,
        previousState: existing,
        details: updateFields,
      });

      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Archive Company (soft-delete per SRS §9.6) ─────────────────────────────

router.delete(
  "/companies/:id",
  authorize("companies:archive"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;

      const [existing] = await db
        .select()
        .from(companies)
        .where(
          and(
            eq(companies.id, req.params.id),
            eq(companies.orgId, orgId),
            isNull(companies.archivedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("Company", req.params.id);
      }

      // Archive, never hard-delete (BR-SW-12)
      await db
        .update(companies)
        .set({
          archivedAt: new Date(),
          lifecycleState: "archived",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(companies.id, req.params.id),
            eq(companies.orgId, orgId),
          ),
        );

      // Audit log
      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        actorIp:
          (req.headers["x-forwarded-for"] as string) ||
          req.socket.remoteAddress ||
          "",
        action: "archive",
        resourceType: "company",
        resourceId: req.params.id,
        summary: `Archived company: ${existing.name}`,
      });

      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

export default router;
