/**
 * Campaign Store — persistence + business rules for outreach campaigns
 * (PRD §10.6, SRS §5.6 FR-OUT, UC-02)
 *
 * Owns:
 *   - campaign CRUD + engagement aggregation (dashboard list)
 *   - recipient enrollment (contact link)
 *   - the human-approval gate (FR-OUT-02): nothing sends from draft/pending
 *     without explicit approval
 *   - "sending" (a real email-delivery integration is out of scope for v1:
 *     sending marks the message sent, records it on the Communication Timeline)
 *   - opt-out enforcement (UC-02 F2): once a recipient opts out on a channel,
 *     any downstream send is blocked
 *   - engagement outcomes → Knowledge Repository + Timeline
 */

import { eq, and, isNull, desc, sql, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  campaigns,
  campaignRecipients,
  outreachMessages,
  contacts,
  companies,
  timelineEvents,
  knowledgeFacts,
  evidence,
  factEvidence,
  auditLogs,
  organizations,
} from "@workspace/db/schema";
import {
  BusinessRuleError,
  NotFoundError,
} from "../../middlewares/error-handler";
import {
  ensureAgentsForOrg,
  setAgentRuntime,
  enqueueTask,
  startTask,
  completeTask,
  failTask,
} from "../agents/store";
import { createNotification } from "../notifications/service";
import type {
  CampaignView,
  RecipientView,
  OutreachMessageView,
  CampaignStatus,
  CampaignChannelType,
  PersonalizationElement,
  MessageApprovalState,
} from "./types";
import { writeAudit } from "../audit/service";

// ─── Campaign lifecycle ─────────────────────────────────────────────────────

export interface CreateCampaignInput {
  orgId: string;
  ownerId: string | null;
  name: string;
  segment?: string | null;
  objective?: string | null;
  channelType?: CampaignChannelType;
  targetCount?: number;
  status?: CampaignStatus;
  contactIds?: string[];
}

/** Create a campaign and, optionally, enroll initial recipients. */
export async function createCampaign(
  input: CreateCampaignInput,
): Promise<CampaignView> {
  const targetAccounts =
    input.targetCount ?? (input.contactIds ? input.contactIds.length : 0);
  const [row] = await db
    .insert(campaigns)
    .values({
      orgId: input.orgId,
      ownerId: input.ownerId,
      name: input.name,
      segment: input.segment ?? null,
      objective: input.objective ?? null,
      channelType: input.channelType ?? "email",
      status: input.status ?? "draft",
      targetAccounts,
    })
    .returning();

  if (input.contactIds && input.contactIds.length > 0) {
    await enrollRecipients(input.orgId, row.id, input.contactIds);
  }

  await writeAudit({
    orgId: input.orgId,
    actorId: input.ownerId,
    action: "create",
    resourceType: "campaign",
    resourceId: row.id,
    summary: `Created campaign: ${row.name}`,
    details: { channelType: row.channelType, status: row.status },
  });

  return toCampaignView(row, {
    enrolled: input.contactIds?.length ?? 0,
    sent: 0,
    opens: 0,
    replies: 0,
    meetings: 0,
    pendingApproval: 0,
  });
}

/** Get a single campaign view (aggregated engagement). */
export async function getCampaign(
  orgId: string,
  campaignId: string,
): Promise<CampaignView> {
  const [row] = await db
    .select()
    .from(campaigns)
    .where(
      and(
        eq(campaigns.orgId, orgId),
        eq(campaigns.id, campaignId),
        isNull(campaigns.archivedAt),
      ),
    )
    .limit(1);
  if (!row) throw new NotFoundError("Campaign", campaignId);
  const agg = await aggregateCampaign(orgId, campaignId);
  return toCampaignView(row, agg);
}

/** List campaigns for the dashboard, most recent first. */
export async function listCampaigns(orgId: string): Promise<CampaignView[]> {
  const rows = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.orgId, orgId), isNull(campaigns.archivedAt)))
    .orderBy(desc(campaigns.createdAt));

  const result: CampaignView[] = [];
  for (const row of rows) {
    const agg = await aggregateCampaign(orgId, row.id);
    result.push(toCampaignView(row, agg));
  }
  return result;
}

/** Set a campaign lifecycle; activating stamps startedAt. */
export async function setCampaignStatus(
  orgId: string,
  campaignId: string,
  status: CampaignStatus,
  actorId: string | null = null,
): Promise<CampaignView> {
  const patch: Record<string, unknown> = { status };
  if (status === "active" || status === "completed") {
    patch.startedAt = new Date();
    if (status === "completed") patch.completedAt = new Date();
  }
  await db
    .update(campaigns)
    .set(patch)
    .where(and(eq(campaigns.orgId, orgId), eq(campaigns.id, campaignId)));
  await writeAudit({
    orgId,
    actorId,
    action: "update",
    resourceType: "campaign",
    resourceId: campaignId,
    summary: `Campaign status → ${status}`,
    details: { status },
  });
  return getCampaign(orgId, campaignId);
}

// ─── Recipient enrollment ───────────────────────────────────────────────────

/** Enroll contacts into a campaign (skips already-enrolled or opted-out). */
export async function enrollRecipients(
  orgId: string,
  campaignId: string,
  contactIds: string[],
): Promise<number> {
  const existing = await db
    .select({ contactId: campaignRecipients.contactId })
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.campaignId, campaignId),
      ),
    );
  const have: Record<string, boolean> = {};
  for (const e of existing) have[e.contactId] = true;

  let added = 0;
  for (const contactId of contactIds) {
    if (have[contactId]) continue;
    have[contactId] = true;
    await db
      .insert(campaignRecipients)
      .values({
        orgId,
        campaignId,
        contactId,
        status: "enrolled",
        step: 1,
      })
      .onConflictDoNothing();
    added++;
  }

  const count = await countEnrolled(orgId, campaignId);
  await db
    .update(campaigns)
    .set({ targetAccounts: count })
    .where(and(eq(campaigns.orgId, orgId), eq(campaigns.id, campaignId)));
  return added;
}

/** List enrolled recipients with contact + company enrichment. */
export async function listRecipients(
  orgId: string,
  campaignId: string,
): Promise<RecipientView[]> {
  const rows = await db
    .select({
      r: campaignRecipients,
      contact: contacts,
      companyName: companies.name,
    })
    .from(campaignRecipients)
    .leftJoin(contacts, eq(contacts.id, campaignRecipients.contactId))
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.campaignId, campaignId),
        isNull(campaignRecipients.archivedAt),
      ),
    );

  return rows.map(({ r, contact, companyName }) => ({
    id: r.id,
    contactId: r.contactId,
    firstName: contact?.firstName ?? "Unknown",
    lastName: contact?.lastName ?? "",
    email: contact?.email ?? null,
    jobTitle: contact?.jobTitle ?? null,
    companyName: companyName ?? null,
    status: r.status,
    step: r.step,
    lastChannel: r.lastChannel,
    lastEngagedAt: r.lastEngagedAt ? r.lastEngagedAt.toISOString() : null,
    optedOutAt: r.optedOutAt ? r.optedOutAt.toISOString() : null,
  }));
}

// ─── Messages + Approval Gate ───────────────────────────────────────────────

/** List outreach messages for a campaign (or a single recipient). */
export async function listMessages(
  orgId: string,
  campaignId: string,
  approvalState?: MessageApprovalState,
  limit = 100,
): Promise<OutreachMessageView[]> {
  const conditions = [
    eq(outreachMessages.orgId, orgId),
    eq(outreachMessages.campaignId, campaignId),
    isNull(outreachMessages.archivedAt),
  ];
  if (approvalState) {
    conditions.push(eq(outreachMessages.approvalState, approvalState));
  }

  const rows = await db
    .select({
      m: outreachMessages,
      contact: contacts,
      companyName: companies.name,
    })
    .from(outreachMessages)
    .leftJoin(contacts, eq(contacts.id, outreachMessages.contactId))
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(and(...conditions))
    .orderBy(desc(outreachMessages.createdAt))
    .limit(limit);

  return rows.map(({ m, contact, companyName }) =>
    toMessageView(m, contact, companyName),
  );
}

/**
 * Get one message's persisted row. Throws if not found.
 * Exported for the send/approve/reject routes.
 */
export async function getMessageRow(
  orgId: string,
  messageId: string,
): Promise<typeof outreachMessages.$inferSelect> {
  const [row] = await db
    .select()
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.orgId, orgId),
        eq(outreachMessages.id, messageId),
        isNull(outreachMessages.archivedAt),
      ),
    )
    .limit(1);
  if (!row) throw new NotFoundError("OutreachMessage", messageId);
  return row;
}

/** Human approval gate — approve a draft so it can be sent (FR-OUT-02). */
export async function approveMessage(
  orgId: string,
  messageId: string,
  reviewedBy: string | null,
): Promise<OutreachMessageView> {
  const row = await getMessageRow(orgId, messageId);
  if (row.approvalState === "sent") {
    throw new BusinessRuleError("This message was already sent.");
  }
  if (row.approvalState === "rejected") {
    throw new BusinessRuleError(
      "This message was rejected. Generate a new draft to send.",
    );
  }

  const recipient = await getRecipientRow(orgId, row.recipientId);
  assertCanSend(recipient, "approve");

  await db
    .update(outreachMessages)
    .set({ approvalState: "approved" })
    .where(and(eq(outreachMessages.orgId, orgId), eq(outreachMessages.id, messageId)));

  await logAudit(orgId, reviewedBy, "approve", "outreach_message", messageId);
  const view = await getMessage(orgId, messageId);
  if (view) return view;
  throw new NotFoundError("OutreachMessage", messageId);
}

/** Reject an AI draft (it stays stored, marked rejected). */
export async function rejectMessage(
  orgId: string,
  messageId: string,
  reviewedBy: string | null,
): Promise<OutreachMessageView> {
  await getMessageRow(orgId, messageId);
  await db
    .update(outreachMessages)
    .set({ approvalState: "rejected" })
    .where(and(eq(outreachMessages.orgId, orgId), eq(outreachMessages.id, messageId)));
  await logAudit(orgId, reviewedBy, "reject", "outreach_message", messageId);
  const view = await getMessage(orgId, messageId);
  if (view) return view;
  throw new NotFoundError("OutreachMessage", messageId);
}

/**
 * "Send" a message. v1 has no real email integration: sending marks the
 * message sent, stamps sentAt, steps the recipient forward, and records a
 * Communication Timeline event (UC-02 postconditions). Enforces the approval
 * gate + opt-out halt before sending (FR-OUT-02, UC-02 F2).
 */
export async function sendMessage(
  orgId: string,
  messageId: string,
  actorId: string | null,
): Promise<OutreachMessageView> {
  const row = await getMessageRow(orgId, messageId);
  if (row.approvalState === "sent") {
    throw new BusinessRuleError("This message has already been sent.");
  }

if (row.approvalState !== "approved") {
      // FR-ADM-03 / FR-OUT-02: the org's AI automation policy may auto-approve
      // drafts. `manual` (default) always requires a human approver; higher
      // policies auto-send based on the model's confidence on the draft
      // (confidenceScore is 0–100).
      const policy = await getAutoSendPolicy(orgId);
      const confidence = row.confidenceScore ?? 0;
      const eligible =
        policy === "full_auto" ||
        (policy === "low_risk_auto" && confidence >= 80);

      if (eligible && row.approvalState !== "rejected") {
      await db
        .update(outreachMessages)
        .set({ approvalState: "approved" })
        .where(
          and(
            eq(outreachMessages.orgId, orgId),
            eq(outreachMessages.id, messageId),
          ),
        );
    } else {
      throw new BusinessRuleError(
        "AI-generated outreach requires approval before it can be sent (FR-OUT-02).",
      );
    }
  }

  const recipient = await getRecipientRow(orgId, row.recipientId);
  assertCanSend(recipient, "send");

  // Record on the Communication Timeline (UC-02 postconditions).
  const contact = await getContact(orgId, row.contactId);
  const [timelineEvent] = await db
    .insert(timelineEvents)
    .values({
      orgId,
      subjectType: "contact",
      subjectId: row.contactId,
      category: "sales_engagement",
      title: `Outreach sent: ${row.subject}`,
      description:
        `${row.channel} message to ${contact?.firstName ?? "contact"}${contact?.lastName ? " " + contact.lastName : ""}` +
        (row.isFollowUp ? ` (follow-up #${row.followUpStep})` : ""),
      eventDate: new Date(),
      confidenceScore: row.confidenceScore !== null ? row.confidenceScore / 100 : undefined,
      verificationStatus: "verified",
      discoveredBy: row.isFollowUp ? "follow_up_agent" : "email_agent",
    })
    .returning();

  await db
    .update(outreachMessages)
    .set({
      approvalState: "sent",
      sentAt: new Date(),
      sentTimelineEventId: timelineEvent.id,
    })
    .where(and(eq(outreachMessages.orgId, orgId), eq(outreachMessages.id, messageId)));

  // Step the recipient forward so the Follow-Up Agent evaluates next.
  await db
    .update(campaignRecipients)
    .set({
      step: sql`${campaignRecipients.step} + 1`,
      lastChannel: row.channel,
      lastEngagedAt: new Date(),
    })
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.id, row.recipientId),
      ),
    );

  await logAudit(orgId, actorId, "update", "outreach_message", messageId);
  const view = await getMessage(orgId, messageId);
  if (view) return view;
  throw new NotFoundError("OutreachMessage", messageId);
}

/**
 * Opt-out / unsubscribe enforcement (UC-02 F2).
 * Halts all further outreach on the channel immediately + irreversibly for
 * that contact in this campaign. Pending/approved drafts are rejected.
 */
export async function optOut(
  orgId: string,
  messageId: string,
  reason: string | null,
  actorId: string | null,
): Promise<{ recipientId: string; status: string }> {
  const row = await getMessageRow(orgId, messageId);
  const recipient = await getRecipientRow(orgId, row.recipientId);
  if (!recipient) {
    throw new BusinessRuleError("Cannot opt out: recipient enrollment is missing.");
  }

  await db
    .update(campaignRecipients)
    .set({
      status: "opted_out",
      optedOutAt: new Date(),
      optOutReason: reason ?? "Unsubscribed",
    })
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.id, recipient.id),
      ),
    );

  // Reject every pending/approved draft for this recipient so nothing sends.
  await db
    .update(outreachMessages)
    .set({ approvalState: "rejected" })
    .where(
      and(
        eq(outreachMessages.orgId, orgId),
        eq(outreachMessages.recipientId, recipient.id),
        isNull(outreachMessages.archivedAt),
        inArray(outreachMessages.approvalState, ["pending_approval", "approved", "draft"] as never),
      ),
    );

  await logAudit(orgId, actorId, "update", "campaign_recipient", recipient.id);
  return { recipientId: recipient.id, status: "opted_out" };
}

/**
 * Record an engagement outcome back to the Knowledge Repository + Timeline
 * (UC-02 step 7). A reply or meeting-booking surfaces a sales_engagement
 * Timeline event and, for replies, an approved Knowledge Fact so downstream
 * intelligence benefits (FR-OUT-05).
 */
export async function recordEngagement(
  orgId: string,
  messageId: string,
  event:
    | { type: "reply"; snippet: string }
    | { type: "meeting_booked"; detail?: string }
    | { type: "open" }
    | { type: "click" },
  actorId: string | null,
): Promise<void> {
  const row = await getMessageRow(orgId, messageId);

  const contact = await getContact(orgId, row.contactId);
  const name = contact ? `${contact.firstName} ${contact.lastName ?? ""}`.trim() : "Contact";
  const now = new Date();

  if (event.type === "reply") {
    await db
      .update(outreachMessages)
      .set({ repliedAt: now, replySnippet: event.snippet })
      .where(and(eq(outreachMessages.orgId, orgId), eq(outreachMessages.id, messageId)));

    await db
      .update(campaignRecipients)
      .set({ lastEngagedAt: now, lastChannel: row.channel })
      .where(
        and(
          eq(campaignRecipients.orgId, orgId),
          eq(campaignRecipients.id, row.recipientId),
        ),
      );

    // Timeline event (FR-OUT-05).
    await db.insert(timelineEvents).values({
      orgId,
      subjectType: "contact",
      subjectId: row.contactId,
      category: "sales_engagement",
      title: `Reply from ${name}`,
      description: event.snippet,
      eventDate: now,
      confidenceScore: 0.85,
      verificationStatus: "verified",
      discoveredBy: "email_agent",
    });

    // Knowledge Fact — a reply is real, evidence-backed intelligence
    // (UC-02 step 7 → FR-KR-01), linked to a supporting Evidence record.
    await persistEngagementFact(orgId, row, "reply", event.snippet, now);

    // Notification Center (FR-NOT-01/02): a live reply is a high-priority event.
    await createNotification({
      orgId,
      type: "campaign_reply",
      priority: "high",
      title: `Reply from ${name}`,
      body: `${event.snippet.slice(0, 180)}${event.snippet.length > 180 ? "…" : ""}`,
      suggestedAction: "Review the reply and advance the follow-up.",
      entityType: "campaign",
      entityId: row.campaignId,
      link: `/campaigns/${row.campaignId}`,
    });
  } else if (event.type === "meeting_booked") {
    await db
      .update(outreachMessages)
      .set({ meetingBookedAt: now })
      .where(and(eq(outreachMessages.orgId, orgId), eq(outreachMessages.id, messageId)));
    await db
      .update(campaignRecipients)
      .set({ lastEngagedAt: now, lastChannel: row.channel, status: "completed" })
      .where(
        and(
          eq(campaignRecipients.orgId, orgId),
          eq(campaignRecipients.id, row.recipientId),
        ),
      );

    await db.insert(timelineEvents).values({
      orgId,
      subjectType: "contact",
      subjectId: row.contactId,
      category: "sales_engagement",
      title: `Meeting booked with ${name}`,
      description: event.detail ?? "Prospect responded to outreach with a booked meeting.",
      eventDate: now,
      confidenceScore: 0.9,
      verificationStatus: "verified",
      discoveredBy: "email_agent",
    });

    await createNotification({
      orgId,
      type: "campaign_milestone",
      priority: "high",
      title: `Meeting booked with ${name}`,
      body: event.detail ?? "Prospect responded to outreach with a booked meeting.",
      suggestedAction: "Prepare for the meeting and log next steps.",
      entityType: "campaign",
      entityId: row.campaignId,
      link: `/campaigns/${row.campaignId}`,
    });
  } else {
    // open / click — lightweight signal, measured but not persisted to the
    // Knowledge Repository (kept on the recipient only; per FR-OUT-04).
    await db
      .update(campaignRecipients)
      .set({ lastEngagedAt: now, lastChannel: row.channel })
      .where(
        and(eq(campaignRecipients.orgId, orgId), eq(campaignRecipients.id, row.recipientId)),
      );
  }

  await logAudit(orgId, actorId, "update", "outreach_message", messageId);
}

// ─── Internal helpers ───────────────────────────────────────────────────────

/** Reject a draft / cancel an approved-but-unsent send when not allowed. */
function assertCanSend(
  recipient: typeof campaignRecipients.$inferSelect | null,
  action: string,
): void {
  if (!recipient) {
    throw new BusinessRuleError(`Cannot ${action}: recipient enrollment is missing.`);
  }
  if (recipient.optedOutAt) {
    throw new BusinessRuleError(
      "This recipient has opted out. All further outreach on this channel is halted (UC-02 F2).",
    );
  }
}

async function getRecipientRow(
  orgId: string,
  recipientId: string,
): Promise<typeof campaignRecipients.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.id, recipientId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getContact(
  orgId: string,
  contactId: string,
): Promise<typeof contacts.$inferSelect | null> {
  const [row] = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.orgId, orgId), eq(contacts.id, contactId)))
    .limit(1);
  return row ?? null;
}

async function countEnrolled(
  orgId: string,
  campaignId: string,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.campaignId, campaignId),
        isNull(campaignRecipients.archivedAt),
      ),
    );
  return Number(row?.count ?? 0);
}

/** Persist a reply as an evidence-linked Knowledge Fact (UC-02 step 7). */
async function persistEngagementFact(
  orgId: string,
  row: typeof outreachMessages.$inferSelect,
  kind: "reply",
  snippet: string,
  now: Date,
): Promise<void> {
  const sourceUrl =
    `orion:campaign/${row.campaignId}/message/${row.id}/reply`;

  const [ev] = await db
    .insert(evidence)
    .values({
      orgId,
      sourceType: "email_interaction",
      sourceUrl,
      sourceName: "Campaign outreach",
      sourceDate: now,
      content: snippet,
      reliabilityScore: 0.85,
      verificationStatus: "verified",
      collectedBy: "email_agent",
    })
    .returning();

  const [fact] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "contact",
      subjectId: row.contactId,
      category: "engagement_reply",
      label: "Prospect replied to outreach",
      value: snippet,
      reviewState: "approved",
      verificationStatus: "verified",
      confidenceScore: 0.85,
      modifiedBy: null,
      modificationReason: `Engagement recorded from campaign ${row.campaignId} (message ${row.id})`,
    })
    .returning();

  await db.insert(factEvidence).values({ factId: fact.id, evidenceId: ev.id });
  void kind;
}

interface CampaignAggregate {
  enrolled: number;
  sent: number;
  opens: number;
  replies: number;
  meetings: number;
  pendingApproval: number;
}

async function aggregateCampaign(
  orgId: string,
  campaignId: string,
): Promise<CampaignAggregate> {
  const [enrolledRow] = await db
    .select({ count: sql<number>`count(*)` })
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.campaignId, campaignId),
        isNull(campaignRecipients.archivedAt),
      ),
    );

  const [msgRow] = await db
    .select({
      sent: sql<number>`count(*) filter (where ${outreachMessages.approvalState} = 'sent' and ${outreachMessages.sentAt} is not null)`,
      replies: sql<number>`count(*) filter (where ${outreachMessages.repliedAt} is not null)`,
      meetings: sql<number>`count(*) filter (where ${outreachMessages.meetingBookedAt} is not null)`,
      pendingApproval: sql<number>`count(*) filter (where ${outreachMessages.approvalState} = 'pending_approval')`,
    })
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.orgId, orgId),
        eq(outreachMessages.campaignId, campaignId),
        isNull(outreachMessages.archivedAt),
      ),
    );

  const enrolled = Number(enrolledRow?.count ?? 0);
  const sent = Number(msgRow?.sent ?? 0);
  const replies = Number(msgRow?.replies ?? 0);
  const meetings = Number(msgRow?.meetings ?? 0);
  const pendingApproval = Number(msgRow?.pendingApproval ?? 0);

  // v1 open measurement: recipients with any lastEngagedAt (open/click/reply).
  const [recipsRow] = await db
    .select({
      opened: sql<number>`count(*) filter (where ${campaignRecipients.lastEngagedAt} is not null)`,
    })
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.campaignId, campaignId),
        isNull(campaignRecipients.archivedAt),
      ),
    );
  const opens = Number(recipsRow?.opened ?? 0);

  return { enrolled, sent, opens, replies, meetings, pendingApproval };
}

function toCampaignView(
  row: typeof campaigns.$inferSelect,
  agg: CampaignAggregate,
): CampaignView {
  const openRate =
    agg.sent > 0 && agg.opens > 0
      ? Math.min(100, Math.round((agg.opens / agg.sent) * 100))
      : 0;
  const replyRate =
    agg.sent > 0 ? Math.round((agg.replies / agg.sent) * 100) : 0;

  const daysRunning = row.startedAt
    ? Math.max(
        0,
        Math.floor(
          (Date.now() - new Date(row.startedAt).getTime()) / 86400000,
        ),
      )
    : 0;

  // AI Performance Score = blend of engagement + draft confidence.
  const aiScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (openRate * 0.3 +
          replyRate * 0.35 +
          Math.min(agg.meetings * 5, 25) +
          (row.aiScore || 0) * 0.1) *
          (agg.sent > 0 ? 1 : 0.4),
      ),
    ),
  );

  return {
    id: row.id,
    name: row.name,
    status: (row.status as CampaignStatus) ?? "draft",
    channelType: (row.channelType as CampaignChannelType) ?? "email",
    segment: row.segment,
    objective: row.objective,
    targetAccounts: row.targetAccounts,
    enrolled: agg.enrolled,
    sent: agg.sent,
    opens: agg.opens,
    replies: agg.replies,
    meetings: agg.meetings,
    openRate,
    replyRate,
    startDate: row.startedAt ? row.startedAt.toISOString() : null,
    daysRunning,
    aiScore,
    pendingApproval: agg.pendingApproval,
    createdBy: row.ownerId,
  };
}

async function getMessage(
  orgId: string,
  messageId: string,
): Promise<OutreachMessageView | null> {
  const rows = await listMessagesForIds(orgId, [messageId]);
  return rows[0] ?? null;
}

async function listMessagesForIds(
  orgId: string,
  ids: string[],
): Promise<OutreachMessageView[]> {
  const rows = await db
    .select({
      m: outreachMessages,
      contact: contacts,
      companyName: companies.name,
    })
    .from(outreachMessages)
    .leftJoin(contacts, eq(contacts.id, outreachMessages.contactId))
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(
      and(
        eq(outreachMessages.orgId, orgId),
        inArray(outreachMessages.id, ids),
        isNull(outreachMessages.archivedAt),
      ),
    );
  return rows.map(({ m, contact, companyName }) =>
    toMessageView(m, contact, companyName),
  );
}

function toMessageView(
  m: typeof outreachMessages.$inferSelect,
  contact: typeof contacts.$inferSelect | null,
  companyName: string | null,
): OutreachMessageView {
  return {
    id: m.id,
    campaignId: m.campaignId,
    recipientId: m.recipientId,
    contactId: m.contactId,
    contactName: `${contact?.firstName ?? "Unknown"} ${contact?.lastName ?? ""}`.trim(),
    jobTitle: contact?.jobTitle ?? null,
    companyName,
    channel: m.channel,
    subject: m.subject,
    body: m.body,
    aiGenerated: m.aiGenerated,
    approvalState: (m.approvalState as MessageApprovalState) ?? "draft",
    isFollowUp: m.isFollowUp,
    followUpStep: m.followUpStep,
    confidenceScore: m.confidenceScore,
    rationale: m.rationale,
    personalization: (m.personalization ?? []) as PersonalizationElement[],
    sentAt: m.sentAt ? m.sentAt.toISOString() : null,
    repliedAt: m.repliedAt ? m.repliedAt.toISOString() : null,
    replySnippet: m.replySnippet,
  };
}

// ─── Agent-task tracking shared with the Email/Follow-Up agents ─────────────

/**
 * Wrap an agent job in an AgentTask (visible in the Agent Fleet UI):
 * enqueue → running → complete/error, mirroring the orchestration layer.
 */
export async function trackAgentJob(
  orgId: string,
  agentKey: "email" | "follow_up",
  taskType: string,
  description: string,
  correlationId: string,
  run: () => Promise<unknown>,
): Promise<void> {
  await ensureAgentsForOrg(orgId);
  const task = await enqueueTask(orgId, {
    agentKey,
    type: taskType,
    input: { description },
    correlationId,
    priority: taskType === "follow_up_eval" ? 3 : 5,
  });
  await setAgentRuntime(orgId, agentKey, {
    status: "running",
    currentTask: description,
    progress: 0,
    correlationId,
    cpuPct: agentKey === "email" ? 14 : 6,
    memoryMb: agentKey === "email" ? 90 : 40,
  });
  if (task) await startTask(task.id);
  try {
    const out = await run();
    if (task) await completeTask(task.id, out as never, 0.9);
    await setAgentRuntime(orgId, agentKey, {
      status: "idle",
      currentTask: null,
      progress: 100,
      correlationId: null,
      tasksCompletedDelta: 1,
    });
  } catch (err) {
    if (task) await failTask(task.id, String(err));
    await setAgentRuntime(orgId, agentKey, {
      status: "error",
      lastError: String(err),
    });
    await createNotification({
      orgId,
      type: "agent_failure",
      priority: "critical",
      title: `${agentKey === "email" ? "Email Agent" : "Follow-Up Agent"} task failed`,
      body: `"${description}" errored: ${String(err).slice(0, 240)}`,
      suggestedAction: "Check the Agent Fleet logs and re-run the task.",
      entityType: "agent_task",
      entityId: task?.id ?? correlationId,
      link: "/agents",
    });
    throw err;
  }
}

async function logAudit(
  orgId: string,
  actorId: string | null,
  action: "create" | "update" | "approve" | "reject",
  resourceType: string,
  resourceId: string,
): Promise<void> {
  await db.insert(auditLogs).values({
    orgId,
    actorId: actorId ?? "system",
    actorType: actorId ? "user" : "system",
    action,
    resourceType,
    resourceId,
    summary: `Campaign outreach ${action}: ${resourceType} ${resourceId}`,
  });
}

/** Read the org's AI automation policy (FR-ADM-03). */
async function getAutoSendPolicy(
  orgId: string,
): Promise<"manual" | "low_risk_auto" | "full_auto"> {
  const [org] = await db
    .select({ aiConfig: organizations.aiConfig })
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1);
  return org?.aiConfig?.autoSendPolicy ?? "manual";
}