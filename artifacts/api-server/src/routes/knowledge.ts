/**
 * Knowledge Facts & Evidence Routes (FR-KR-01, FR-KR-03, FR-RC-02)
 *
 * Provides API endpoints for querying and submitting Knowledge Repository facts,
 * inspecting supporting evidence, and approving/rejecting discovered facts.
 *
 * Approval workflow (FR-KR-03): discovered → validated → approved.
 * Rejected facts are archived (never hard-deleted, BR-SW-12) with the
 * rejection reason recorded (per §9.3 archive-not-delete + FR-KR-03 exception).
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, and, isNull, desc, sql, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  knowledgeFacts,
  evidence,
  factEvidence,
  insertKnowledgeFactSchema,
  insertEvidenceSchema,
  auditLogs,
} from "@workspace/db/schema";
import { authorize } from "../middlewares/rbac";
import {
  NotFoundError,
  BusinessRuleError,
  ValidationError,
} from "../middlewares/error-handler";
import { writeAudit, actorFromRequest } from "../services/audit/service";
import type { IdRequest } from "../lib/http";

const router = Router();

// ─── Attach supporting evidence to facts (FR-RC-02, BR-SW-03) ────────────────

async function attachEvidence(rows: Array<typeof knowledgeFacts.$inferSelect>) {
  if (rows.length === 0) return rows as Array<typeof knowledgeFacts.$inferSelect>;

  const factIds = rows.map((f) => f.id);

  const links = await db
    .select()
    .from(factEvidence)
    .where(inArray(factEvidence.factId, factIds));

  if (links.length === 0) return rows as Array<typeof knowledgeFacts.$inferSelect>;

  const evidenceIds = links.map((l) => l.evidenceId);
  const evidenceRows = await db
    .select()
    .from(evidence)
    .where(
      and(eq(evidence.orgId, rows[0].orgId), inArray(evidence.id, evidenceIds)),
    );

  const evidenceById = new Map(evidenceRows.map((e) => [e.id, e]));

  return (rows as Array<typeof knowledgeFacts.$inferSelect & { evidence?: unknown[] }>).map(
    (f) => ({
      ...f,
      evidence: links
        .filter((l) => l.factId === f.id)
        .map((l) => evidenceById.get(l.evidenceId))
        .filter(Boolean),
    }),
  );
}

// ─── List Knowledge Facts ────────────────────────────────────────────────────

router.get(
  "/knowledge/facts",
  authorize("knowledge:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const limit = Math.min(Number(req.query.limit) || 25, 100);
      const offset = Number(req.query.offset) || 0;
      const subjectType = req.query.subject_type as string | undefined;
      const subjectId = req.query.subject_id as string | undefined;
      const reviewState = req.query.review_state as any;
      const includeEvidence = req.query.include_evidence === "true";

      const conditions = [
        eq(knowledgeFacts.orgId, orgId),
        isNull(knowledgeFacts.archivedAt),
      ];

      if (subjectType) conditions.push(eq(knowledgeFacts.subjectType, subjectType));
      if (subjectId) conditions.push(eq(knowledgeFacts.subjectId, subjectId));
      if (reviewState) conditions.push(eq(knowledgeFacts.reviewState, reviewState));

      const [data, countResult] = await Promise.all([
        db
          .select()
          .from(knowledgeFacts)
          .where(and(...conditions))
          .orderBy(desc(knowledgeFacts.updatedAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(knowledgeFacts)
          .where(and(...conditions)),
      ]);

      const rows = includeEvidence ? await attachEvidence(data) : data;

      res.json({
        data: rows,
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

// ─── Get a single Knowledge Fact with its evidence ───────────────────────────

router.get(
  "/knowledge/facts/:id",
  authorize("knowledge:view"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const [fact] = await db
        .select()
        .from(knowledgeFacts)
        .where(
          and(
            eq(knowledgeFacts.id, req.params.id),
            eq(knowledgeFacts.orgId, orgId),
            isNull(knowledgeFacts.archivedAt),
          ),
        )
        .limit(1);

      if (!fact) {
        throw new NotFoundError("KnowledgeFact", req.params.id);
      }

      const [withEvidence] = await attachEvidence([fact]);
      res.json({ data: withEvidence });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Create Knowledge Fact with Evidence (BR-SW-03) ──────────────────────────

router.post(
  "/knowledge/facts",
  authorize("knowledge:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const { fact: factData, evidenceIds, evidence: evidenceInputs } = req.body;

      if (!factData) {
        throw new BusinessRuleError("Fact data is required");
      }

      const parsedFact = insertKnowledgeFactSchema.parse({
        ...factData,
        orgId,
        modifiedBy: req.user!.id,
      });

      // BR-SW-03: every fact must be traceable to ≥1 Evidence object. The fact
      // insert, evidence creation, and link insert run in one transaction so a
      // rule violation rolls back the fact rather than leaving an orphan row.
      const { fact, linkedEvidenceIds } = await db.transaction(async (tx) => {
        const [fact] = await tx.insert(knowledgeFacts).values(parsedFact).returning();

        // Collect evidence ids to link: inline-created evidence takes precedence.
        const linkedEvidenceIds: string[] = [];

        // 1. Inline evidence objects (created in the same request, FR-RC-02).
        if (Array.isArray(evidenceInputs) && evidenceInputs.length > 0) {
          for (const item of evidenceInputs) {
            const parsedEvidence = insertEvidenceSchema.parse({
              ...item,
              orgId,
              collectedBy: item.collectedBy || req.user!.displayName,
            });
            const [created] = await tx
              .insert(evidence)
              .values(parsedEvidence)
              .returning();
            linkedEvidenceIds.push(created.id);
          }
        }

        // 2. Pre-existing evidence ids (BR-SW-03 requires ≥1 evidence reference).
        //    Org-scoped: verify every referenced evidence record belongs to this org
        //    to prevent cross-tenant linking (SRS §14.10 tenant isolation).
        if (Array.isArray(evidenceIds) && evidenceIds.length > 0) {
          const preExisting = evidenceIds.filter(
            (eId: string) => !linkedEvidenceIds.includes(eId),
          );
          if (preExisting.length > 0) {
            const rows = await tx
              .select({ id: evidence.id })
              .from(evidence)
              .where(
                and(eq(evidence.orgId, orgId), inArray(evidence.id, preExisting)),
              );
            linkedEvidenceIds.push(...rows.map((r) => r.id));
          }
        }

        // BR-SW-03 enforcement: no evidence, no fact.
        if (linkedEvidenceIds.length === 0) {
          throw new BusinessRuleError(
            "A knowledge fact must be traceable to at least one Evidence object (BR-SW-03)",
            {
              factId: fact.id,
              provided: { evidenceIds, evidence: evidenceInputs },
            },
          );
        }

        await tx.insert(factEvidence).values(
          linkedEvidenceIds.map((evidenceId) => ({
            factId: fact.id,
            evidenceId,
          })),
        );

        return { fact, linkedEvidenceIds };
      });

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        action: "create",
        resourceType: "knowledge_fact",
        resourceId: fact.id,
        summary: `Created fact: [${fact.category}] ${fact.label} = ${fact.value}`,
      });

      const [withEvidence] = await attachEvidence([fact]);
      res.status(201).json({ data: withEvidence });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Approve Knowledge Fact (FR-KR-03) ───────────────────────────────────────

router.post(
  "/knowledge/facts/:id/approve",
  authorize("knowledge:approve"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;

      const [existing] = await db
        .select()
        .from(knowledgeFacts)
        .where(
          and(
            eq(knowledgeFacts.id, req.params.id),
            eq(knowledgeFacts.orgId, orgId),
            isNull(knowledgeFacts.archivedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("KnowledgeFact", req.params.id);
      }

      if (existing.reviewState === "archived") {
        throw new BusinessRuleError(
          "This fact is archived and cannot be approved.",
        );
      }

      const [updated] = await db
        .update(knowledgeFacts)
        .set({
          reviewState: "approved",
          verificationStatus: "verified",
          confidenceScore: existing.confidenceScore ?? 0.85,
          modifiedBy: req.user!.id,
          updatedAt: new Date(),
        })
        .where(and(eq(knowledgeFacts.id, req.params.id), eq(knowledgeFacts.orgId, orgId)))
        .returning();

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        action: "approve",
        resourceType: "knowledge_fact",
        resourceId: updated.id,
        summary: `Approved fact: ${updated.label}`,
        previousState: existing,
      });

      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Reject Knowledge Fact (FR-KR-03 exception flow — archive w/ reason) ─────

router.post(
  "/knowledge/facts/:id/reject",
  authorize("knowledge:approve"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;

      const reason =
        typeof req.body?.reason === "string" && req.body.reason.trim()
          ? req.body.reason.trim()
          : "Rejected by reviewer";

      const [existing] = await db
        .select()
        .from(knowledgeFacts)
        .where(
          and(
            eq(knowledgeFacts.id, req.params.id),
            eq(knowledgeFacts.orgId, orgId),
            isNull(knowledgeFacts.archivedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError("KnowledgeFact", req.params.id);
      }

      if (existing.reviewState === "archived") {
        throw new BusinessRuleError("This fact is already archived.");
      }

      // Archive, never hard-delete (BR-SW-12). Reason recorded per FR-KR-03.
      const [updated] = await db
        .update(knowledgeFacts)
        .set({
          reviewState: "archived",
          archivedAt: new Date(),
          modificationReason: reason,
          modifiedBy: req.user!.id,
          updatedAt: new Date(),
        })
        .where(and(eq(knowledgeFacts.id, req.params.id), eq(knowledgeFacts.orgId, orgId)))
        .returning();

      await db.insert(auditLogs).values({
        orgId,
        actorId: req.user!.id,
        actorType: "user",
        action: "reject",
        resourceType: "knowledge_fact",
        resourceId: updated.id,
        summary: `Rejected fact: ${updated.label}`,
        previousState: existing,
        details: { reason },
      });

      res.json({ data: updated });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Evidence Explorer (FR-RC-02) ───────────────────────────────────────────

router.get(
  "/evidence",
  authorize("knowledge:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const limit = Math.min(Number(req.query.limit) || 25, 100);
      const offset = Number(req.query.offset) || 0;

      const [data, countResult] = await Promise.all([
        db
          .select()
          .from(evidence)
          .where(and(eq(evidence.orgId, orgId), isNull(evidence.archivedAt)))
          .orderBy(desc(evidence.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ count: sql<number>`count(*)` })
          .from(evidence)
          .where(and(eq(evidence.orgId, orgId), isNull(evidence.archivedAt))),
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
  "/evidence",
  authorize("knowledge:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const orgId = req.user!.orgId;
      const parsed = insertEvidenceSchema.parse({
        ...req.body,
        orgId,
        collectedBy: req.body.collectedBy || req.user!.displayName,
      });

      const [item] = await db.insert(evidence).values(parsed).returning();

      await writeAudit({
        ...actorFromRequest(req),
        orgId,
        action: "create",
        resourceType: "evidence",
        resourceId: item.id,
        summary: `Added evidence: ${item.sourceName ?? item.sourceUrl ?? item.id}`,
        details: { sourceType: item.sourceType },
      });

      res.status(201).json({ data: item });
    } catch (err) {
      next(err);
    }
  },
);

export default router;