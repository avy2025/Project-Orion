/**
 * Schema barrel — exports every table, enum, Zod schema, and type.
 *
 * Drizzle reads this file as its schema entry point (see drizzle.config.ts).
 * The api-server and other consumers import from "@workspace/db/schema".
 */

// ─── Shared Enums & Helpers ─────────────────────────────────────────────────
export {
  objectLifecycleEnum,
  knowledgeReviewEnum,
  verificationStatusEnum,
  userRoleEnum,
  notificationPriorityEnum,
  timelineEventCategoryEnum,
  auditActionEnum,
  relationshipTypeEnum,
  evidenceSourceTypeEnum,
} from "./helpers";

// ─── Organizations ──────────────────────────────────────────────────────────
export {
  organizations,
  insertOrganizationSchema,
  selectOrganizationSchema,
} from "./organizations";
export type { InsertOrganization, Organization } from "./organizations";

// ─── Organization Blueprints (FR-ADM-04) ────────────────────────────────────
export {
  organizationBlueprints,
  insertOrganizationBlueprintSchema,
  selectOrganizationBlueprintSchema,
} from "./organization-blueprints";
export type {
  InsertOrganizationBlueprint,
  OrganizationBlueprint,
} from "./organization-blueprints";

// ─── Users & Teams ──────────────────────────────────────────────────────────
export {
  users,
  teams,
  teamMembers,
  insertUserSchema,
  selectUserSchema,
  insertTeamSchema,
  selectTeamSchema,
} from "./users";
export type { InsertUser, User, InsertTeam, Team } from "./users";

// ─── Authentication Sessions & Organization Invitations ────────────────────
export { authSessions } from "./auth-sessions";
export type { AuthSession } from "./auth-sessions";
export { organizationInvitations } from "./organization-invitations";
export type { OrganizationInvitation } from "./organization-invitations";

// ─── Companies ──────────────────────────────────────────────────────────────
export {
  companies,
  insertCompanySchema,
  selectCompanySchema,
} from "./companies";
export type { InsertCompany, Company } from "./companies";

// ─── Contacts ───────────────────────────────────────────────────────────────
export {
  contacts,
  insertContactSchema,
  selectContactSchema,
} from "./contacts";
export type { InsertContact, Contact } from "./contacts";

// ─── Evidence ───────────────────────────────────────────────────────────────
export {
  evidence,
  insertEvidenceSchema,
  selectEvidenceSchema,
} from "./evidence";
export type { InsertEvidence, Evidence } from "./evidence";

// ─── Knowledge Facts ────────────────────────────────────────────────────────
export {
  knowledgeFacts,
  factEvidence,
  insertKnowledgeFactSchema,
  selectKnowledgeFactSchema,
} from "./knowledge-facts";
export type { InsertKnowledgeFact, KnowledgeFact } from "./knowledge-facts";

// ─── Relationship Edges ─────────────────────────────────────────────────────
export {
  relationshipEdges,
  insertRelationshipEdgeSchema,
  selectRelationshipEdgeSchema,
} from "./relationship-edges";
export type {
  InsertRelationshipEdge,
  RelationshipEdge,
} from "./relationship-edges";

// ─── Timeline Events ────────────────────────────────────────────────────────
export {
  timelineEvents,
  insertTimelineEventSchema,
  selectTimelineEventSchema,
} from "./timeline-events";
export type { InsertTimelineEvent, TimelineEvent } from "./timeline-events";

// ─── Audit Logs ─────────────────────────────────────────────────────────────
export {
  auditLogs,
  insertAuditLogSchema,
  selectAuditLogSchema,
} from "./audit-logs";
export type { InsertAuditLog, AuditLog } from "./audit-logs";

// ─── Research Sessions ──────────────────────────────────────────────────────
export {
  researchSessions,
  insertResearchSessionSchema,
  selectResearchSessionSchema,
} from "./research-sessions";
export type {
  InsertResearchSession,
  ResearchSession,
} from "./research-sessions";

// ─── AI Agents & Orchestration (PRD §10.7, SRS §5.7 FR-ORC) ─────────────────
export {
  agents,
  insertAgentSchema,
  selectAgentSchema,
} from "./agents";
export type { InsertAgent, Agent } from "./agents";

export {
  agentTasks,
  insertAgentTaskSchema,
  selectAgentTaskSchema,
} from "./agent-tasks";
export type { InsertAgentTask, AgentTask } from "./agent-tasks";

// ─── Explainability (SRS §5.10 FR-XAI, UC-04) ───────────────────────────────
export {
  explanations,
  insertExplanationSchema,
  selectExplanationSchema,
} from "./explanations";
export type { InsertExplanation, Explanation } from "./explanations";

// ─── Outreach & Campaign Intelligence (PRD §10.6, SRS §5.6 FR-OUT) ──────────
export {
  campaigns,
  insertCampaignSchema,
  selectCampaignSchema,
} from "./campaigns";
export type { InsertCampaign, Campaign } from "./campaigns";

export {
  campaignRecipients,
  insertCampaignRecipientSchema,
  selectCampaignRecipientSchema,
} from "./campaign-recipients";
export type {
  InsertCampaignRecipient,
  CampaignRecipient,
} from "./campaign-recipients";

export {
  outreachMessages,
  insertOutreachMessageSchema,
  selectOutreachMessageSchema,
} from "./outreach-messages";
export type {
  InsertOutreachMessage,
  OutreachMessage,
} from "./outreach-messages";

// ─── Notifications (PRD §10.12, SRS §5.12 FR-NOT) ────────────────────────────
export {
  notifications,
  insertNotificationSchema,
  selectNotificationSchema,
} from "./notifications";
export type { InsertNotification, Notification } from "./notifications";

// ─── Integrations & CRM Sync (PRD §10.8, SRS §5.8 FR-CRM / UC-03) ───────────
export {
  integrationStatusEnum,
  syncDirectionEnum,
  docKindEnum,
} from "./helpers";

export {
  integrationConnections,
  integrationSyncs,
  fieldConflicts,
  insertIntegrationConnectionSchema,
  selectIntegrationConnectionSchema,
  insertIntegrationSyncSchema,
  insertFieldConflictSchema,
} from "./integrations";
export type {
  IntegrationConnection,
  IntegrationSync,
  FieldConflict,
  InsertFieldConflict,
  IntegrationConfig,
} from "./integrations";

// ─── Provider Call Log (Phase 6 cost tracking) ──────────────────────────────
export {
  providerCallLog,
  insertProviderCallLogSchema,
  selectProviderCallLogSchema,
} from "./provider-call-log";
export type {
  InsertProviderCallLog,
  ProviderCallLog,
} from "./provider-call-log";

// ─── Content Library / Repository (PRD §10.9) ────────────────────────────────
export {
  documentFolders,
  documents,
  insertDocumentFolderSchema,
  insertDocumentSchema,
  selectDocumentSchema,
} from "./documents";
export type { DocumentFolder, Document, InsertDocument } from "./documents";