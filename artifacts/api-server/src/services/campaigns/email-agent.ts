/**
 * Email Agent — AI-assisted draft generation for outreach campaigns
 * (PRD §10.6, SRS §5.6 FR-OUT)
 *
 * Drafts are grounded in approved Knowledge Facts about the target company
 * and contact (FR-OUT-01): every personalized claim embeds an explicit
 * fact reference that the Personalization Inspector renders for the human
 * reviewer (FR-OUT-05). Drafts are persisted as pending_approval and never
 * reach a recipient without human sign-off (FR-OUT-02, BR-SW-02).
 */

import { eq, and, isNull, inArray } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  outreachMessages,
  campaignRecipients,
  contacts,
  companies,
  knowledgeFacts,
} from "@workspace/db/schema";
import {
  BusinessRuleError,
  NotFoundError,
} from "../../middlewares/error-handler";
import { trackAgentJob } from "./store";
import type { PersonalizationElement } from "./types";

interface DraftContext {
  companyName: string;
  companyFacts: FactSeed[];
  contactFacts: FactSeed[];
  firstName: string;
  lastName: string;
  jobTitle: string | null;
}

interface FactSeed {
  id: string;
  category: string;
  label: string;
  value: string;
}

const CONTACT_FACT_CATS = [
  "role",
  "tenure",
  "expertise",
  "background",
  "engagement_reply",
];

/**
 * Generate a personalized outreach draft for one enrolled recipient and
 * persist it as pending_approval (FR-OUT-01 + approval gate FR-OUT-02).
 */
export async function generateDraftForRecipient(
  orgId: string,
  campaignId: string,
  recipientId: string,
  subject: string | null,
  body: string | null,
): Promise<typeof outreachMessages.$inferSelect> {
  const ctx = await loadDraftContext(orgId, campaignId, recipientId);

  // If the human already supplied copy, use it verbatim (still recorded as
  // AI-assisted with the fact map for the Inspector).
  const personalization = buildPersonalization(ctx);
  const generated = subject && body
    ? { subject, body }
    : composeDraft(ctx, personalization);
  const confidence = computeConfidence(ctx);

  await db
    .update(campaignRecipients)
    .set({ status: "draft_generated" })
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.id, recipientId),
      ),
    );

  const [row] = await db
    .insert(outreachMessages)
    .values({
      orgId,
      campaignId,
      recipientId,
      contactId: ctx.contactId,
      channel: "email",
      subject: generated.subject,
      body: generated.body,
      aiGenerated: true,
      approvalState: "pending_approval",
      isFollowUp: false,
      followUpStep: 0,
      confidenceScore: confidence,
      rationale: buildRationale(ctx, confidence),
      personalization,
    })
    .returning();

  return row;
}

/**
 * Generate drafts for every enrolled recipient of a campaign.
 * Wrapped in an AgentTask so the run shows up in the Agent Fleet UI.
 */
export async function generateCampaignDrafts(
  orgId: string,
  campaignId: string,
  subject?: string | null,
  body?: string | null,
): Promise<{ generated: number }> {
  let generated = 0;
  await trackAgentJob(
    orgId,
    "email",
    "draft_generation",
    `Generate personalized drafts for campaign ${campaignId}`,
    campaignId,
    async () => {
      const recipients = await db
        .select()
        .from(campaignRecipients)
        .where(
          and(
            eq(campaignRecipients.orgId, orgId),
            eq(campaignRecipients.campaignId, campaignId),
            isNull(campaignRecipients.archivedAt),
            inArray(campaignRecipients.status, ["enrolled", "draft_generated"]),
          ),
        );
      for (const r of recipients) {
        // Skip opted-out recipients (UC-02 F2).
        if (r.optedOutAt) continue;
        await generateDraftForRecipient(
          orgId,
          campaignId,
          r.id,
          subject ?? null,
          body ?? null,
        );
        generated++;
      }
      return { generated };
    },
  );
  return { generated };
}

// ─── Draft context ──────────────────────────────────────────────────────────

async function loadDraftContext(
  orgId: string,
  campaignId: string,
  recipientId: string,
): Promise<DraftContext & { contactId: string }> {
  const [recipient] = await db
    .select()
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.orgId, orgId),
        eq(campaignRecipients.id, recipientId),
        isNull(campaignRecipients.archivedAt),
      ),
    )
    .limit(1);
  if (!recipient) throw new NotFoundError("CampaignRecipient", recipientId);

  const [content] = await db
    .select({ contact: contacts, companyName: companies.name })
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(and(eq(contacts.orgId, orgId), eq(contacts.id, recipient.contactId)))
    .limit(1);
  if (!content?.contact) {
    throw new BusinessRuleError(
      `Recipient ${recipientId} has no linked contact — cannot draft.`,
    );
  }
  const contact = content.contact;
  const companyId = contact.companyId;
  void campaignId;

  const factRows = companyId
    ? await db
        .select()
        .from(knowledgeFacts)
        .where(
          and(
            eq(knowledgeFacts.orgId, orgId),
            eq(knowledgeFacts.reviewState, "approved"),
            eq(knowledgeFacts.verificationStatus, "verified"),
            isNull(knowledgeFacts.archivedAt),
            inArray(knowledgeFacts.subjectType, ["company", "contact"]),
          ),
        )
        .orderBy(knowledgeFacts.createdAt)
        .limit(120)
    : [];

  const companyFacts: FactSeed[] = [];
  const contactFacts: FactSeed[] = [];
  for (const f of factRows) {
    const seed: FactSeed = {
      id: f.id,
      category: f.category,
      label: f.label,
      value: f.value,
    };
    if (f.subjectType === "company" && f.subjectId === companyId) {
      companyFacts.push(seed);
    } else if (f.subjectType === "contact" && f.subjectId === contact.id) {
      contactFacts.push(seed);
    }
  }

  return {
    contactId: contact.id,
    companyName: content.companyName ?? "your company",
    companyFacts,
    contactFacts,
    firstName: contact.firstName ?? "there",
    lastName: contact.lastName ?? "",
    jobTitle: contact.jobTitle,
  };
}

// ─── Composition ────────────────────────────────────────────────────────────

/** Deterministic fact picker so the same campaign context yields a steady draft. */
function pickFact(
  ctx: DraftContext,
  fn: (f: FactSeed) => boolean,
): FactSeed | undefined {
  const matches = ctx.companyFacts
    .concat(ctx.contactFacts)
    .filter(fn);
  return matches.length > 0 ? matches[0] : undefined;
}

function buildPersonalization(
  ctx: DraftContext,
): PersonalizationElement[] {
  const used: PersonalizationElement[] = [];

  const flagship = pickFact(
    ctx,
    (f) =>
      !CONTACT_FACT_CATS.includes(f.category.toLowerCase()) &&
      ![
        "revenue",
        "funding",
        "employee_count",
        "headcount",
        "product",
        "product_launch",
      ]
        .some((k) => f.category.toLowerCase().includes(k)),
  );
  if (flagship) {
    used.push({
      factId: flagship.id,
      factLabel: flagship.label,
      factValue: flagship.value,
      category: flagship.category,
      section: "opening",
    });
  }

  const revenue = pickFact(ctx, (f) =>
    f.category.toLowerCase().includes("revenue"),
  );
  if (revenue) {
    used.push({
      factId: revenue.id,
      factLabel: revenue.label,
      factValue: revenue.value,
      category: revenue.category,
      section: "body",
    });
  }

  const knownContact = ctx.contactFacts.find((f) =>
    f.category.toLowerCase().includes("role") ||
    f.category.toLowerCase().includes("expertise"),
  );
  if (knownContact) {
    used.push({
      factId: knownContact.id,
      factLabel: knownContact.label,
      factValue: knownContact.value,
      category: knownContact.category,
      section: "opening",
    });
  }

  const use = used.reduce<Map<string, PersonalizationElement>>((acc, el) => {
    acc.set(el.factId, el);
    return acc;
  }, new Map());
  return Array.from(use.values());
}

/** Compose subject + body around the personalized fact references. */
function composeDraft(
  ctx: DraftContext,
  personalization: PersonalizationElement[],
): { subject: string; body: string } {
  const flagship = personalization.find((p) => p.section === "opening");
  const revenue = personalization.find((p) => p.section === "body");
  const role = ctx.jobTitle ?? ctx.firstName;

  const subject = flagship
    ? `${flagship.factLabel} — a thought for ${ctx.firstName} at ${ctx.companyName}`
    : `An idea for ${ctx.companyName}`;

  const lines: string[] = [];
  lines.push(`Hi ${ctx.firstName},`);
  lines.push("");
  lines.push(
    flagship
      ? `I noticed ${ctx.companyName}'s ${flagship.factLabel?.toLowerCase()} (${flagship.factValue}) and thought it was worth a conversation.`
      : `I've been following ${ctx.companyName} and think there may be a meaningful opportunity here.`,
  );
  if (role) {
    lines.push(
      `As ${role.startsWith("a") || role.startsWith("an") ? "" : ""}${role.includes(" ") ? role : `a ${role}`}${knownSuffix(ctx)}, you're closer to this than most.`,
    );
  }
  if (revenue) {
    lines.push(
      `Your ${revenue.factLabel?.toLowerCase() || "revenue"} (${revenue.factValue}) suggests momentum — I'd love to share what we're seeing with peers in your space.`,
    );
  }
  lines.push("");
  lines.push("Would a 15-minute call this week be useful?");
  lines.push("");
  lines.push("Best,");

  return { subject, body: lines.join("\n") };
}

function knownSuffix(ctx: DraftContext): string {
  const role = ctx.contactFacts.find((f) =>
    f.category.toLowerCase().includes("role") ||
    f.category.toLowerCase().includes("tenure"),
  );
  return role ? ` given your ${role.label?.toLowerCase() || "role"}` : "";
}

// ─── Rationale + confidence ─────────────────────────────────────────────────

function computeConfidence(ctx: DraftContext): number {
  // Confidence = grounding density of approved facts behind the draft.
  const score = 55 + ctx.companyFacts.length * 6 + ctx.contactFacts.length * 4;
  return Math.max(40, Math.min(97, score));
}

function buildRationale(
  ctx: DraftContext,
  confidence: number,
): string {
  const companyUsed = ctx.companyFacts.length;
  const contactUsed = ctx.contactFacts.length;
  return (
    `Drafted by the Email Agent from ${companyUsed} approved company fact(s) ` +
    `and ${contactUsed} approved contact fact(s) in the Knowledge Repository. ` +
    `Confidence ${confidence}/100 reflects fact grounding, not fluency. ` +
    `Reviewed guests: none — subject to human approval before send (FR-OUT-02).`
  );
}