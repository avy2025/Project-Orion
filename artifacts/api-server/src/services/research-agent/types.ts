/**
 * Research Agent — shared types (PRD §10.3, SRS §5.3 FR-RC, UC-01)
 *
 * These shapes mirror what the Research Center UI renders: Agent Status,
 * Session Timeline, Research Results, Supporting Evidence, Sources,
 * Extracted Facts, Confidence Score, and Knowledge Contribution.
 */

export type ResearchPlanType =
  | "sales_discovery"
  | "competitor_analysis"
  | "investment_due_diligence"
  | "partnership_evaluation"
  | "custom";

export type AgentRunStatus = "queued" | "running" | "complete" | "no_findings" | "incomplete" | "error";

/** One Research Agent sub-agent shown in "Agent Status". */
export interface AgentActivity {
  name: string;
  task: string;
  status: "queued" | "running" | "complete" | "pending";
  progress: number; // 0–100
  duration: string; // human duration readout
}

/** One Session Timeline event. */
export interface SessionEvent {
  time: string;
  event: string;
  detail: string;
  type: "session" | "agent" | "data" | "result" | "alert" | "running";
}

/** A synthesized finding (Research Results + Knowledge Contribution). */
export interface ResearchFinding {
  id: string;
  title: string;
  detail: string;
  confidence: number; // 0–100
  tag: string;
  tagColor: string;
  /** Underlying KnowledgeFact id once persisted (approve/reject target). */
  factId?: string | null;
  /** Evidence ids backing this finding (BR-SW-03). */
  evidenceIds: string[];
  approved?: boolean;
  rejected?: boolean;
  contradiction?: { title: string; detail: string } | null;
}

/** Supporting Evidence row. */
export interface EvidenceView {
  id: string;
  title: string;
  snippet: string;
  source: string;
  date: string;
  relevance: "high" | "medium" | "low";
  url: string | null;
}

/** Sources consulted row. */
export interface SourceView {
  name: string;
  type: string;
  records: number;
  status: "live" | "stale";
  sync: string;
}

/** Extracted fact row. */
export interface FactView {
  fact: string;
  category: string;
  verified: boolean;
  reviewState: string;
}

/** Confidence score + breakdown (SRS §9.9, FR-KR-02). */
export interface ConfidenceView {
  overall: number;
  breakdown: Array<{ label: string; score: number }>;
}

/** Contradiction flagged for user resolution (FR-RC-04). */
export interface ContradictionView {
  title: string;
  detail: string;
  /** Category + label of the candidate fact that conflicts. */
  category: string;
  label: string;
  candidateValue: string;
  existingValue: string;
  /** FK to the conflicting approved fact — null for cross-provider disagreements. */
  existingFactId: string | null;
  /**
   * FK to the candidate KnowledgeFact that this contradiction belongs to
   * (the newly persisted finding). Lets a downstream check resolve
   * contradiction → factId → review_state in one query to decide whether the
   * conflict is still unresolved by human review (i.e. review_state is
   * "discovered"/"validated", not "approved"/"archived").
   */
  factId?: string | null;
}

/** Full session-state projection persisted on research_sessions. */
export interface ResearchSessionState {
  agents: AgentActivity[];
  events: SessionEvent[];
  findings: ResearchFinding[];
  evidence: EvidenceView[];
  sources: SourceView[];
  facts: FactView[];
  confidence: ConfidenceView;
  contradictions: ContradictionView[];
  summary: string | null;
}
