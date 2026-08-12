/**
 * Content Library Routes (PRD §10.9)
 *
 * Real document store API backing the `/repository` UI: folder tree, tag chips,
 * grid/list reads with filters, document detail + content, manual create,
 * folder create, view counting, archive, and the Research Center → Content
 * Library export (source = research_session).
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authorize } from "../middlewares/rbac";
import { ValidationError } from "../middlewares/error-handler";
import { writeAudit, actorFromRequest } from "../services/audit/service";
import {
  listDocuments,
  listFolders,
  listTags,
  getDocument,
  createDocument,
  updateDocument,
  archiveDocument,
  incrementViews,
  createFolder,
  exportResearchSession,
  getRepositoryStats,
  type DocumentKind,
} from "../services/repository/service";

const router = Router();

const kindEnum = ["battle_card", "playbook", "brief", "report", "template", "case_study"] as const;

// ─── Repository meta (folder tree / tags / stats) ───────────────────────────

router.get(
  "/documents/folders",
  authorize("documents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await listFolders(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/documents/tags",
  authorize("documents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await listTags(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/documents/stats",
  authorize("documents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await getRepositoryStats(req.user!.orgId) });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Create (folders + manual docs + research export) ──────────────────────

const createFolderSchema = z.object({ name: z.string().min(1).max(120) });

router.post(
  "/documents/folders",
  authorize("documents:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createFolderSchema.parse(req.body);
      const folder = await createFolder(req.user!.orgId, req.user!.id, parsed.name);
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "create",
        resourceType: "document_folder",
        resourceId: folder.id,
        summary: `Created folder: ${folder.name}`,
      });
      res.status(201).json({ data: folder });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid folder", err.issues));
      else next(err);
    }
  },
);

const createDocSchema = z.object({
  title: z.string().min(1).max(240),
  description: z.string().max(2000).nullable().optional(),
  folderId: z.string().nullable().optional(),
  kind: z.enum(kindEnum).optional(),
  tags: z.array(z.string().min(1).max(60)).max(12).optional(),
  contentType: z.enum(["markdown", "pdf", "docx"]).optional(),
  content: z.string().min(1),
});

router.post(
  "/documents",
  authorize("documents:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDocSchema.parse(req.body);
      const doc = await createDocument({
        orgId: req.user!.orgId,
        userId: req.user!.id,
        folderId: parsed.folderId ?? null,
        title: parsed.title,
        description: parsed.description ?? null,
        kind: parsed.kind as DocumentKind | undefined,
        tags: parsed.tags,
        contentType: parsed.contentType,
        content: parsed.content,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "create",
        resourceType: "document",
        resourceId: doc.id,
        summary: `Created document: ${doc.title}`,
      });
      res.status(201).json({ data: doc });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid document", err.issues));
      else next(err);
    }
  },
);

const exportResearchSchema = z.object({
  sessionId: z.string().min(1),
  folderId: z.string().nullable().optional(),
});

router.post(
  "/documents/from-research",
  authorize("documents:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = exportResearchSchema.parse(req.body);
      const doc = await exportResearchSession(
        req.user!.orgId,
        req.user!.id,
        parsed.sessionId,
        { folderId: parsed.folderId ?? null },
      );
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "create",
        resourceType: "document",
        resourceId: doc.id,
        summary: `Exported research session ${parsed.sessionId} to Content Library`,
        details: { sourceSessionId: parsed.sessionId },
      });
      res.status(201).json({ data: doc });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid export request", err.issues));
      else next(err);
    }
  },
);

// ─── List ───────────────────────────────────────────────────────────────────

router.get(
  "/documents",
  authorize("documents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const folderId = typeof req.query.folderId === "string" ? req.query.folderId : undefined;
      const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const tag = typeof req.query.tag === "string" ? req.query.tag : undefined;
      const limit = Number(req.query.limit ?? 100);
      const offset = Number(req.query.offset ?? 0);
      const { data, total } = await listDocuments(req.user!.orgId, {
        folderId,
        kind,
        search,
        tag,
        limit: Number.isFinite(limit) ? limit : 100,
        offset: Number.isFinite(offset) ? offset : 0,
      });
      res.json({
        data,
        pagination: { total, limit, offset, hasMore: offset + data.length < total },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Detail / actions ───────────────────────────────────────────────────────

router.get(
  "/documents/:id",
  authorize("documents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json({ data: await getDocument(req.user!.orgId, String(req.params.id)) });
    } catch (err) {
      next(err);
    }
  },
);

const updateDocSchema = createDocSchema.partial().and(
  z.object({
    title: z.string().min(1).max(240).optional(),
    content: z.string().min(1).optional(),
  }),
);

router.patch(
  "/documents/:id",
  authorize("documents:update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = updateDocSchema.parse(req.body);
      const doc = await updateDocument(req.user!.orgId, String(req.params.id), {
        title: parsed.title,
        description: parsed.description,
        folderId: parsed.folderId,
        kind: parsed.kind as DocumentKind | undefined,
        tags: parsed.tags,
        content: parsed.content,
      });
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "update",
        resourceType: "document",
        resourceId: doc.id,
        summary: `Updated document: ${doc.title}`,
        details: parsed,
      });
      res.json({ data: doc });
    } catch (err) {
      if (err instanceof z.ZodError) next(new ValidationError("Invalid document update", err.issues));
      else next(err);
    }
  },
);

router.delete(
  "/documents/:id",
  authorize("documents:archive"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await archiveDocument(req.user!.orgId, String(req.params.id));
      await writeAudit({
        ...actorFromRequest(req),
        orgId: req.user!.orgId,
        action: "archive",
        resourceType: "document",
        resourceId: String(req.params.id),
        summary: "Archived document",
        critical: true,
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/documents/:id/view",
  authorize("documents:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await incrementViews(req.user!.orgId, String(req.params.id));
      res.json({ data: { ok: true } });
    } catch (err) {
      next(err);
    }
  },
);

export default router;