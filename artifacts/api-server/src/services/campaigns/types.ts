/**
 * Outreach & Campaign Intelligence — shared types (PRD §10.6, SRS §5.6 FR-OUT)
 *
 * UI-facing shapes for the Campaigns dashboard: campaign list rows with
 * aggregated engagement metrics, campaign detail with enrolled recipients,
 * and outreach message rows carrying the personalization rationale + fact
 * mapping used by the Personalization Inspector (FR-OUT-05).
 */

// ─── Campaign ───────────────────────────────────────────────────────────────

export type CampaignStatus = "draft" | "active" | "paused" | "completed";
export type CampaignChannelType = "email" | "linkedin" | "abm" | "multi-channel";

/** One row in the Campaigns dashboard list (engagement aggregated). */
export interface CampaignView {
  id: string;
  name: string;
  status: CampaignStatus;
  channelType: CampaignChannelType;
  segment: string | null;
  objective: string | null;
  targetAccounts: number;
  enrolled: number;
  sent: number;
  opens: number;
  replies: number;
  meetings: number;
  openRate: number;
  replyRate: number;
  startDate: string | null;
  daysRunning: number;
  aiScore: number;
  pendingApproval: number;
  createdBy: string | null;
}

// ─── Recipient ──────────────────────────────────────────────────────────────

export interface RecipientView {
  id: string;
  contactId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  jobTitle: string | null;
  companyName: string | null;
  status: string;
  step: number;
  lastChannel: string | null;
  lastEngagedAt: string | null;
  optedOutAt: string | null;
}

// ─── Outreach Messages ──────────────────────────────────────────────────────

export type MessageApprovalState =
  | "draft"
  | "pending_approval"
  | "approved"
  | "rejected"
  | "sent";

export interface PersonalizationElement {
  factId: string;
  factLabel: string;
  factValue: string;
  category: string;
  /** Where in the copy this fact was used (subject | opening | body | cta). */
  section: string;
}

export interface OutreachMessageView {
  id: string;
  campaignId: string;
  recipientId: string;
  contactId: string;
  contactName: string;
  jobTitle: string | null;
  companyName: string | null;
  channel: string;
  subject: string;
  body: string;
  aiGenerated: boolean;
  approvalState: MessageApprovalState;
  isFollowUp: boolean;
  followUpStep: number;
  confidenceScore: number | null;
  rationale: string | null;
  personalization: PersonalizationElement[];
  sentAt: string | null;
  repliedAt: string | null;
  replySnippet: string | null;
}

// ─── Follow-Up recommendations (FR-OUT-04) ──────────────────────────────────

export interface FollowUpRecommendation {
  message: OutreachMessageView;
  recommendation:
    | "continue"
    | "follow_up"
    | "escalate"
    | "stop";
  reason: string;
}