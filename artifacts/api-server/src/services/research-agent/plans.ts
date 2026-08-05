/**
 * Research Plans (PRD §10.3 Signature Capability, FR-RC-01)
 *
 * Predefined investigation strategies the Research Agent can run. Each plan
 * carries an objective template and a set of research threads (sub-agents)
 * that define what evidence the agent looks for and how findings are tagged.
 */

import type { ResearchPlanType } from "./types";

export interface ResearchThread {
  /** Sub-agent name shown in "Agent Status". */
  agentName: string;
  /** Task description shown under the agent row. */
  task: string;
  /** Finding tag (e.g. "Pipeline Risk"). */
  tag: string;
  /** Tailwind classes for the tag chip. */
  tagColor: string;
  /** Category filter(s) for the underlying knowledge facts. */
  categories: string[];
}

export interface ResearchPlan {
  type: ResearchPlanType;
  label: string;
  objective: string;
  threads: ResearchThread[];
}

export const RESEARCH_PLANS: Record<ResearchPlanType, ResearchPlan> = {
  sales_discovery: {
    type: "sales_discovery",
    label: "Sales Discovery",
    objective:
      "Identify buying signals, expansion opportunities, and engagement risks for a target account.",
    threads: [
      {
        agentName: "Web Intelligence Agent",
        task: "Scanning web, social, and job-posting sources for buying signals",
        tag: "Buying Signal",
        tagColor: "bg-green-50 text-green-700 border-green-100",
        categories: ["hiring", "expansion", "procurement", "technology_adoption"],
      },
      {
        agentName: "Data Synthesis Agent",
        task: "Merging company profile, funding, and revenue signals",
        tag: "Account Intelligence",
        tagColor: "bg-blue-50 text-blue-700 border-blue-100",
        categories: ["annual_revenue", "funding_round", "ipo", "valuation"],
      },
      {
        agentName: "Fact Verification Agent",
        task: "Cross-checking candidate facts against the Knowledge Repository",
        tag: "Verified",
        tagColor: "bg-blue-50 text-blue-700 border-blue-100",
        categories: [],
      },
    ],
  },
  competitor_analysis: {
    type: "competitor_analysis",
    label: "Competitor Analysis",
    objective:
      "Evaluate a competitor's positioning, product gaps, and go-to-market signals to sharpen differentiation.",
    threads: [
      {
        agentName: "Competitive Intelligence Agent",
        task: "Analyzing product, pricing, and technology positioning",
        tag: "Competitive",
        tagColor: "bg-red-50 text-red-700 border-red-100",
        categories: ["product_launch", "technology_adoption", "competitive_intelligence"],
      },
      {
        agentName: "Market Signal Agent",
        task: "Tracking hiring, leadership, and event-based market signals",
        tag: "Market Signal",
        tagColor: "bg-amber-50 text-amber-700 border-amber-100",
        categories: ["hiring_activity", "leadership_move", "expansion"],
      },
      {
        agentName: "Threat Verifier Agent",
        task: "Verifying threat signals against multiple sources",
        tag: "Threat",
        tagColor: "bg-red-50 text-red-700 border-red-100",
        categories: [],
      },
    ],
  },
  investment_due_diligence: {
    type: "investment_due_diligence",
    label: "Investment Due Diligence",
    objective:
      "Assess financial health, leadership stability, and growth trajectory for investment decisions.",
    threads: [
      {
        agentName: "Financial Analyst Agent",
        task: "Reviewing funding rounds, revenue, and valuation data",
        tag: "Financial",
        tagColor: "bg-blue-50 text-blue-700 border-blue-100",
        categories: ["annual_revenue", "funding_round", "ipo", "valuation"],
      },
      {
        agentName: "Leadership Risk Agent",
        task: "Evaluating leadership stability and key decision-makers",
        tag: "Leadership",
        tagColor: "bg-amber-50 text-amber-700 border-amber-100",
        categories: ["leadership_move"],
      },
      {
        agentName: "Growth Verifier Agent",
        task: "Cross-checking hiring and technology adoption as growth proxies",
        tag: "Growth",
        tagColor: "bg-green-50 text-green-700 border-green-100",
        categories: ["hiring_activity", "technology_adoption", "product_launch"],
      },
    ],
  },
  partnership_evaluation: {
    type: "partnership_evaluation",
    label: "Partnership Evaluation",
    objective:
      "Evaluate strategic fit, technology overlap, and relationship strength for a potential partnership.",
    threads: [
      {
        agentName: "Strategic Fit Agent",
        task: "Assessing industry, product, and technology alignment",
        tag: "Strategic Fit",
        tagColor: "bg-blue-50 text-blue-700 border-blue-100",
        categories: ["technology_adoption", "product_launch"],
      },
      {
        agentName: "Relationship Agent",
        task: "Mapping existing relationships and decision-makers",
        tag: "Relationship",
        tagColor: "bg-indigo-50 text-indigo-700 border-indigo-100",
        categories: ["leadership_move"],
      },
      {
        agentName: "Risk Analyst Agent",
        task: "Scanning for competitive or market risks",
        tag: "Risk",
        tagColor: "bg-amber-50 text-amber-700 border-amber-100",
        categories: ["competitive_intelligence"],
      },
    ],
  },
  custom: {
    type: "custom",
    label: "Custom Research",
    objective: "Investigate the requested topic and synthesize evidence-backed findings.",
    threads: [
      {
        agentName: "Research Agent",
        task: "Investigating the requested topic across available sources",
        tag: "Finding",
        tagColor: "bg-blue-50 text-blue-700 border-blue-100",
        categories: [],
      },
      {
        agentName: "Data Synthesis Agent",
        task: "Synthesizing evidence into structured findings",
        tag: "Insight",
        tagColor: "bg-indigo-50 text-indigo-700 border-indigo-100",
        categories: [],
      },
      {
        agentName: "Fact Verification Agent",
        task: "Verifying findings against the Knowledge Repository",
        tag: "Verified",
        tagColor: "bg-blue-50 text-blue-700 border-blue-100",
        categories: [],
      },
    ],
  },
};

export function getResearchPlan(type: ResearchPlanType): ResearchPlan {
  return RESEARCH_PLANS[type];
}
