/**
 * Agent registry — the canonical set of agents (PRD §10.7 Core Features)
 *
 * Ships the built-in agents. The registry is extensible (PRD §10.7 Future
 * Vision: "new agents can be added without redesigning the orchestration") —
 * adding an agent here is sufficient to make it part of the fleet.
 */

import type { AgentDefinition, AgentKey } from "./types";

export const AGENT_DEFINITIONS: AgentDefinition[] = [
  {
    key: "research",
    name: "Research Agent",
    role: "Gathers organizational evidence and verifies facts",
    description:
      "Discovers company and contact research, technology signals, and supporting evidence. Completes structured investigations end to end.",
    sources: ["SEC EDGAR", "Crunchbase", "LinkedIn", "Company sites"],
    scope: ["knowledge:create", "knowledge:view", "evidence:create"],
    version: "2.3.0",
  },
  {
    key: "documentation",
    name: "Documentation Agent",
    role: "Maintains organizational memory & investigation records",
    description:
      "Records research activity, assumptions, and unresolved questions. Keeps audit logs and investigation history traceable.",
    sources: ["Audit Log", "Session Logs", "Knowledge Repository"],
    scope: "audit:view,audit:create,knowledge:view".split(","),
    version: "1.4.0",
  },
  {
    key: "personal_assistant",
    name: "Personal Assistant",
    role: "Executive summaries & cross-agent prioritization",
    description:
      "Synthesizes what other agents have already found into executive summaries and prioritized recommendations. Never performs deep research itself.",
    sources: ["Research Agent", "Documentation Agent", "Knowledge Repository"],
    scope: "knowledge:view,analytics:view_org".split(","),
    version: "1.9.0",
  },
  {
    key: "explainability",
    name: "Explainability Engine",
    role: "Explains every recommendation — evidence, agent, confidence",
    description:
      "Attaches contributing evidence, confidence, and contributing-agent metadata to every AI-generated object at generation time.",
    sources: ["Evidence", "Confidence Engine", "Conflict Detector"],
    scope: "knowledge:view,analytics:view_org".split(","),
    version: "1.2.0",
  },
  {
    key: "web_intelligence",
    name: "Web Intelligence Agent",
    role: "Crawls web, social, and job-posting sources for signals",
    description:
      "Scans news, social, funding, and job sources, and extracts structured account intelligence in real time.",
    sources: ["LinkedIn", "Company sites", "Job boards"],
    scope: "knowledge:view,evidence:create".split(","),
    version: "2.4.1",
  },
  {
    key: "data_synthesis",
    name: "Data Synthesis Agent",
    role: "Aggregates signals into unified profiles and findings",
    description:
      "Merges company profile, funding, technology, and relationship signals into unified intelligence and executive briefs.",
    sources: ["G2", "SEC EDGAR", "LinkedIn"],
    scope: "knowledge:view,knowledge:create".split(","),
    version: "3.1.0",
  },
  {
    key: "fact_verification",
    name: "Fact Verification Agent",
    role: "Cross-checks facts, assigns confidence, flags conflicts",
    description:
      "Cross-references extracted facts against the Knowledge Repository to assign confidence scores and flag contradictions.",
    sources: ["SEC EDGAR", "Crunchbase", "Knowledge Repository"],
    scope: "knowledge:read,knowledge:create,evidence:create".split(","),
    version: "1.8.3",
  },
  {
    key: "email",
    name: "Email Agent",
    role: "Drafts personalized outreach grounded in account intelligence",
    description:
      "Drafts personalized outreach using company summary, recent timeline events, buying signals, and prior interactions. Every draft carries a personalization rationale and confidence score (FR-OUT-01).",
    sources: ["Knowledge Repository", "Company Intelligence", "Timeline"],
    scope: "outreach:create,knowledge:view,timeline:view".split(","),
    version: "1.1.0",
  },
  {
    key: "follow_up",
    name: "Follow-Up Agent",
    role: "Monitors engagement and recommends next outreach actions",
    description:
      "Monitors active campaigns and, based on prospect behaviour (no reply after N days, opens, replies), recommends continuing or adjusting outreach. Suggestions always pass the human-approval gate (FR-OUT-04).",
    sources: ["Outreach Messages", "Communication Timeline"],
    scope: "outreach:create,knowledge:view,timeline:view".split(","),
    version: "1.1.0",
  },
];

export function getAgentDefinition(key: AgentKey): AgentDefinition | undefined {
  return AGENT_DEFINITIONS.find((a) => a.key === key);
}