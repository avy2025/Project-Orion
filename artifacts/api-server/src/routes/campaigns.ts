/**
 * Campaign Intelligence Routes (PRD §10.6, SRS §5.6 FR-OUT, UC-02)
 *
 * Endpoints for the Campaigns dashboard:
 *   - campaign CRUD + engagement aggregation (/api/campaigns)
 *   - recipient enrollment
 *   - Email Agent draft generation (per-recipient or whole campaign)
 *   - the human-approval gate: approve / reject pending drafts (FR-OUT-02)
 *   - "send" (v1: marks sent + records Communication Timeline event)
 *   - opt-out enforcement (UC-02 F2) + engagement recording (reply/meeting)
 *   - Follow-Up Agent evaluation + recommendations (FR-OUT-04)
 */

import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authorize } from "../middlewares/rbac";
import { ValidationError } from "../middlewares/error-handler";
import type { IdRequest, CampaignMessageRequest } from "../lib/http";
import {
  createCampaign,
  getCampaign,
  listCampaigns,
  setCampaignStatus,
  enrollRecipients,
  listRecipients,
  listMessages,
  approveMessage,
  rejectMessage,
  sendMessage,
  optOut,
  recordEngagement,
} from "../services/campaigns/store";
import { generateCampaignDrafts } from "../services/campaigns/email-agent";
import { evaluateCampaignFollowUps } from "../services/campaigns/follow-up-agent";

const router = Router();

// ─── Campaign CRUD ───────────────────────────────────────────────────────────

const createCampaignSchema = z.object({
  name: z.string().min(1).max(240),
  segment: z.string().max(1000).optional().nullable(),
  objective: z.string().max(2000).optional().nullable(),
  channelType: z
    .enum(["email", "linkedin", "abm", "multi-channel"])
    .optional()
    .default("email"),
  status: z
    .enum(["draft", "active", "paused", "completed"])
    .optional()
    .default("draft"),
  contactIds: z.array(z.string()).max(500).optional(),
});

router.post(
  "/campaigns",
  authorize("outreach:create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createCampaignSchema.parse(req.body);
      const campaign = await createCampaign({
        orgId: req.user!.orgId,
        ownerId: req.user!.id,
        name: parsed.name,
        segment: parsed.segment ?? null,
        objective: parsed.objective ?? null,
        channelType: parsed.channelType,
        status: parsed.status,
        contactIds: parsed.contactIds,
      });
      res.status(201).json({ data: campaign });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid campaign request", err.issues));
        return;
      }
      next(err);
    }
  },
);

router.get(
  "/campaigns",
  authorize("outreach:view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const items = await listCampaigns(req.user!.orgId);
      res.json({ data: items });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/campaigns/:id",
  authorize("outreach:view"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const campaign = await getCampaign(req.user!.orgId, req.params.id);
      res.json({ data: campaign });
    } catch (err) {
      next(err);
    }
  },
);

const updateStatusSchema = z.object({
  status: z.enum(["draft", "active", "paused", "completed"]),
});

router.patch(
  "/campaigns/:id/status",
  authorize("outreach:create"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = updateStatusSchema.parse(req.body);
      const campaign = await setCampaignStatus(
        req.user!.orgId,
        req.params.id,
        parsed.status,
        req.user!.id,
      );
      res.json({ data: campaign });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid status request", err.issues));
        return;
      }
      next(err);
    }
  },
);

// ─── Recipient enrollment ────────────────────────────────────────────────────

const enrollSchema = z.object({
  contactIds: z.array(z.string()).min(1).max(500),
});

router.post(
  "/campaigns/:id/recipients",
  authorize("outreach:create"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = enrollSchema.parse(req.body);
      const added = await enrollRecipients(
        req.user!.orgId,
        req.params.id,
        parsed.contactIds,
      );
      res.status(201).json({ data: { added, status: "ok" } });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid enrollment request", err.issues));
        return;
      }
      next(err);
    }
  },
);

router.get(
  "/campaigns/:id/recipients",
  authorize("outreach:view"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const items = await listRecipients(req.user!.orgId, req.params.id);
      res.json({ data: items });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Email Agent draft generation (FR-OUT-01) ────────────────────────────────

const generateSchema = z.object({
  subject: z.string().max(500).optional().nullable(),
  body: z.string().max(10000).optional().nullable(),
});

router.post(
  "/campaigns/:id/generate",
  authorize("outreach:create"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = generateSchema.parse(req.body ?? {});
      const result = await generateCampaignDrafts(
        req.user!.orgId,
        req.params.id,
        parsed.subject ?? null,
        parsed.body ?? null,
      );
      res.status(201).json({ data: result });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid generate request", err.issues));
        return;
      }
      next(err);
    }
  },
);

// ─── Messages + approval gate (FR-OUT-02) ───────────────────────────────────

router.get(
  "/campaigns/:id/outreach",
  authorize("outreach:view"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const state =
        typeof req.query.state === "string" ? req.query.state : undefined;
      const items = await listMessages(
        req.user!.orgId,
        req.params.id,
        state as "draft" | "pending_approval" | "approved" | "rejected" | "sent" | undefined,
      );
      res.json({ data: items });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/campaigns/:id/messages/:messageId/approve",
  authorize("outreach:approve"),
  async (req: CampaignMessageRequest, res: Response, next: NextFunction) => {
    try {
      const message = await approveMessage(
        req.user!.orgId,
        req.params.messageId,
        req.user!.id,
      );
      res.json({ data: message });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/campaigns/:id/messages/:messageId/reject",
  authorize("outreach:approve"),
  async (req: CampaignMessageRequest, res: Response, next: NextFunction) => {
    try {
      const message = await rejectMessage(
        req.user!.orgId,
        req.params.messageId,
        req.user!.id,
      );
      res.json({ data: message });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/campaigns/:id/messages/:messageId/send",
  authorize("outreach:approve"),
  async (req: CampaignMessageRequest, res: Response, next: NextFunction) => {
    try {
      const message = await sendMessage(
        req.user!.orgId,
        req.params.messageId,
        req.user!.id,
      );
      res.json({ data: message });
    } catch (err) {
      next(err);
    }
  },
);

// ─── Opt-out + engagement outcomes ──────────────────────────────────────────

const optOutSchema = z.object({
  reason: z.string().max(500).optional().nullable(),
});

router.post(
  "/campaigns/:id/messages/:messageId/opt-out",
  authorize("outreach:opt_out"),
  async (req: CampaignMessageRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = optOutSchema.parse(req.body ?? {});
      const result = await optOut(
        req.user!.orgId,
        req.params.messageId,
        parsed.reason ?? null,
        req.user!.id,
      );
      res.json({ data: result });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid opt-out request", err.issues));
        return;
      }
      next(err);
    }
  },
);

const engagementSchema = z.object({
  type: z.enum(["reply", "meeting_booked", "open", "click"]),
  snippet: z.string().max(2000).optional(),
  detail: z.string().max(2000).optional(),
});

router.post(
  "/campaigns/:id/messages/:messageId/engagement",
  authorize("outreach:create"),
  async (req: CampaignMessageRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = engagementSchema.parse(req.body);
      const event =
        parsed.type === "reply"
          ? { type: "reply" as const, snippet: parsed.snippet ?? "Replied to outreach." }
          : parsed.type === "meeting_booked"
            ? { type: "meeting_booked" as const, detail: parsed.detail }
            : { type: parsed.type };
      await recordEngagement(req.user!.orgId, req.params.messageId, event, req.user!.id);
      res.json({ data: { status: "ok" } });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError("Invalid engagement request", err.issues));
        return;
      }
      next(err);
    }
  },
);

// ─── Follow-Up Agent (FR-OUT-04) ─────────────────────────────────────────────

router.post(
  "/campaigns/:id/follow-up/evaluate",
  authorize("outreach:create"),
  async (req: IdRequest, res: Response, next: NextFunction) => {
    try {
      const recommendations = await evaluateCampaignFollowUps(
        req.user!.orgId,
        req.params.id,
      );
      res.json({ data: recommendations });
    } catch (err) {
      next(err);
    }
  },
);

export default router;