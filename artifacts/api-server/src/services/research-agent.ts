/**
 * Research Agent service — barrel (PRD §10.3)
 */
export * from "./research-agent/types";
export { getResearchPlan, RESEARCH_PLANS } from "./research-agent/plans";
export { runEngine } from "./research-agent/engine";
export {
  createAndRun,
  getSession,
  listSessions,
  approveFinding,
  rejectFinding,
} from "./research-agent/index";
export { isLlmConfigured, getLlmProvider } from "./research-agent/llm";
export type { ResearchPlanType } from "./research-agent/types";