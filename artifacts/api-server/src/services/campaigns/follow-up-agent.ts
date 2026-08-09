/**
 * Follow-Up Agent — next-step recommendations per recipient (PRD §10.6,
 * SRS §5.6 FR-OUT-04)
 *
 * After a message is sent, the Follow-Up Agent evaluates each recipient:
 *   - replied    → escalate to the human (a reply is a live conversation)
 *   - engaged    → follow up with a step-2 draft (same approval gate)
 *   - silenced N days → one follow-up draft proposes new, different context
 *   - opted out  → stop (UC-02 F2)
 * Every follow-up draft carries its own personalization map + rationale and
 * still requires explicit human approval (FR-OUT-02).
 */

import { eq, and, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  outreachMessages,
  campaignRecipients,
  contacts,
  companies,
  knowledgeFacts,
} from "@workspace/db/schema";
import { NotFoundError } from "../../middlewares/error-handler";
import { trackAgentJob } from "./store";
import type { FollowUpRecommendation } from "./types";

/** Days without a reply before a second draft is warranted. */
const FOLLOW_UP_WAIT_DAYS = 3;
/** Max follow-ups per recipient (never spam — UC-02 F2 consistent). */
const MAX_FOLLOW_UP_STEP = 2;

interface FollowUpRow {
  message: typeof outreachMessages.$inferSelect;
  recipient: typeof campaignRecipients.$inferSelect;
}

/**
 * Evaluate a campaign's sent messages and generate recommended follow-up
 * drafts for those that warrant a next touch. Returns the recommendations.
 * Runs inside an AgentTask (visible in the Agent Fleet UI).
 */
export async function evaluateCampaignFollowUps(
  orgId: string,
  campaignId: string,
): Promise<FollowUpRecommendation[]> {
  const recommendations: FollowUpRecommendation[] = [];

  await trackAgentJob(
    orgId,
    "follow_up",
    "follow_up_eval",
    `Evaluate follow-ups for campaign ${campaignId}`,
    campaignId,
    async () => {
      const rows = await loadCandidateMessages(orgId, campaignId);
      for (const { message, recipient } of rows) {
        const outcome = decide(message, recipient);
        switch (outcome.kind) {
          case "continue":
          case "stop":
            break;
          case "escalate":
            recommendations.push({
              message: await toMessageView(orgId, message),
              recommendation: "escalate",
              reason: outcome.reason,
            });
            break;
          case "follow_up": {
            const draft = await createFollowUpDraft(
              orgId,
              campaignId,
              message,
              recipient,
              outcome.reason,
            );
            if (draft) {
              recommendations.push({
                message: draft,
                recommendation: "follow_up",
                reason: outcome.reason,
              });
            }
            break;
          }
        }
      }
      return { evaluated: rows.length, recommended: recommendations.length };
    },
  );

  return recommendations;
}

// ─── Evaluation ─────────────────────────────────────────────────────────────

type Decision =
  | { kind: "follow_up"; reason: string }
  | { kind: "escalate"; reason: string }
  | { kind: "continue"; reason: string }
  | { kind: "stop"; reason: string };

function decide(
  message: typeof outreachMessages.$inferSelect,
  recipient: typeof campaignRecipients.$inferSelect,
): Decision {
  if (recipient.optedOutAt) {
    return { kind: "stop", reason: "Recipient has opted out — keep outreach halted (UC-02 F2)." };
  }
  if (message.repliedAt || message.meetingBookedAt) {
    return { kind: "escalate", reason: "Recipient engaged with your outreach — hand off to a human for a live conversation." };
  }
  if ((message.followUpStep ?? 0) >= MAX_FOLLOW_UP_STEP || (recipient.step || 1) > MAX_FOLLOW_UP_STEP) {
    return { kind: "stop", reason: `Follow-up limit (${MAX_FOLLOW_UP_STEP}) reached — no further automated touches.` };
  }
  if (message.sentAt) {
    const waitMs = FOLLOW_UP_WAIT_DAYS * 86400000;
    const elapsed = Date.now() - new Date(message.sentAt).getTime();
    if (elapsed < waitMs) {
      return {
        kind: "continue",
        reason: `Message sent ${Math.max(1, Math.floor(elapsed / 86400000))} day(s) ago — within the ${FOLLOW_UP_WAIT_DAYS}-day wait window.`,
      };
    }
  }
  return {
    kind: "follow_up",
    reason: `Silence for ${FOLLOW_UP_WAIT_DAYS}+ days after the previous touch — a fresh, fact-anchored follow-up is warranted.`,
  };
}

// ─── Follow-up draft creation ───────────────────────────────────────────────

async function createFollowUpDraft(
  orgId: string,
  campaignId: string,
  prior: typeof outreachMessages.$inferSelect,
  recipient: typeof campaignRecipients.$inferSelect,
  reason: string,
): Promise<ReturnType<typeof toMessageView> | null> {
  const nextStep = (prior.followUpStep ?? 0) + 1;
  if (nextStep > MAX_FOLLOW_UP_STEP) return null;

  const contact = await getContact(orgId, prior.contactId);
  const companyName = await getCompanyName(orgId, contact?.companyId ?? null);
  const firstName = contact?.firstName ?? "there";

  // Pull a fresh, approved fact not yet used in the prior draft.
  const freshFacts = await getFreshFacts(
    orgId,
    prior.contactId,
    (prior.personalization ?? []) as { factId: string }[],
  );
  const hook = freshFacts[0] ?? null;

  const subject = hook
    ? `Following up ${nextStep > 1 ? `again ` : ""}— ${hook.label}`
    : `Quick follow-up`;
  const body = [
    `Hi ${firstName},`,
    "",
    hook
      ? `Circling back on my note earlier. I came across ${hook.label?.toLowerCase()} (${hook.value}) and it reinforced why I reached out.`
      : "Circling back in case my note landed during a busy week.",
    "",
    "Happy to adjust the conversation to whatever's most relevant on your side.",
    "",
    "Best,",
  ].join("\n");

  const [draft] = await db
    .insert(outreachMessages)
    .values({
      orgId,
      campaignId,
      recipientId: recipient.id,
      contactId: prior.contactId,
      channel: prior.channel,
      subject,
      body,
      aiGenerated: true,
      approvalState: "pending_approval",
      isFollowUp: true,
      followUpStep: nextStep,
      confidenceScore: hook ? 82 : 70,
      rationale: `Follow-up #${nextStep} proposed by the Follow-Up Agent. ${reason}${hook ? ` Anchored on new fact: ${hook.label}.` : ""} Requires approval before send (FR-OUT-02).`,
      personalization: hook
        ? [
            {
              factId: hook.id,
              factLabel: hook.label,
              factValue: hook.value,
              category: hook.category,
              section: "body",
            },
          ]
        : [],
    })
    .returning();

  return toMessageView(orgId, draft);
}

// ─── Loaders ────────────────────────────────────────────────────────────────

async function loadCandidateMessages(
  orgId: string,
  campaignId: string,
): Promise<FollowUpRow[]> {
  const rows = await db
    .select({
      message: outreachMessages,
      recipient: campaignRecipients,
    })
    .from(outreachMessages)
    .leftJoin(
      campaignRecipients,
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.id, outreachMessages.recipientId),
      ),
    )
    .where(
      and(
        eq(outreachMessages.orgId, orgId),
        eq(outreachMessages.campaignId, campaignId),
        eq(outreachMessages.approvalState, "sent"),
        isNull(outreachMessages.archivedAt),
      ),
    )
    .orderBy(outreachMessages.createdAt);

  return rows.map(({ message, recipient }) => ({
    message,
    recipient: recipient!,
  }));
}

async function getFreshFacts(
  orgId: string,
  contactId: string,
  usedFacts: { factId: string }[],
): Promise<
  Array<{ id: string; category: string; label: string; value: string }>
> {
  const usedIds = new Set(usedFacts.map((u) => u.factId));
  const [contact] = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.orgId, orgId), eq(contacts.id, contactId)))
    .limit(1);
  if (!contact) return [];

  const rows = await db
    .select()
    .from(knowledgeFacts)
    .where(
      and(
        eq(knowledgeFacts.orgId, orgId),
        eq(knowledgeFacts.reviewState, "approved"),
        eq(knowledgeFacts.verificationStatus, "verified"),
        isNull(knowledgeFacts.archivedAt),
        eq(knowledgeFacts.subjectType, "company"),
        eq(knowledgeFacts.subjectId, contact.companyId!),
      ),
    )
    .orderBy(knowledgeFacts.createdAt)
    .limit(40);

  return rows
    .filter((f) => !usedIds.has(f.id))
    .map((f) => ({
      id: f.id,
      category: f.category,
      label: f.label,
      value: f.value,
    }));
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

async function getCompanyName(
  orgId: string,
  companyId: string | null,
): Promise<string | null> {
  if (!companyId) return null;
  const [row] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.orgId, orgId), eq(companies.id, companyId)))
    .limit(1);
  return row?.name ?? null;
}

import type { OutreachMessageView } from "./types";
async function toMessageView(
  orgId: string,
  m: typeof outreachMessages.$inferSelect,
): Promise<OutreachMessageView & { companyName?: string | null }> {
  void orgId;
  return {
    id: m.id,
    campaignId: m.campaignId,
    recipientId: m.recipientId,
    contactId: m.contactId,
    contactName: m.contactId,
    jobTitle: null,
    companyName: null,
    channel: m.channel,
    subject: m.subject,
    body: m.body,
    aiGenerated: m.aiGenerated,
    approvalState: (m.approvalState as "draft" | "pending_approval" | "approved" | "rejected" | "sent"),
    isFollowUp: m.isFollowUp,
    followUpStep: m.followUpStep ?? 0,
    confidenceScore: m.confidenceScore,
    rationale: m.rationale,
    personalization: (m.personalization ?? []) as never,
    sentAt: m.sentAt ? m.sentAt.toISOString() : null,
    repliedAt: m.repliedAt ? m.repliedAt.toISOString() : null,
    replySnippet: m.replySnippet,
  };
}