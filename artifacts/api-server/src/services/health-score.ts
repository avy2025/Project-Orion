/**
 * Company Health Score Service (FR-CI-02, PRD §10.2 Core Features)
 *
 * The Company Health Score is a computed field, NOT a stored constant. It
 * reflects organizational maturity and engagement potential, scored across
 * five evidence-backed factors:
 *
 *   1. Growth              — revenue / employee-count trajectory
 *   2. Hiring              — workforce expansion signals
 *   3. Funding             — funding rounds & financial strength
 *   4. Technology Adoption — breadth & recency of the tech stack
 *   5. Leadership Stability— stability of the leadership team
 *
 * Weighting (weights sum to 100):
 *   growth 25%, hiring 20%, funding 20%, tech adoption 15%, leadership 20%.
 *
 * Each factor is derived from Knowledge Repository facts, Timeline events,
 * and the company's recorded tech stack. The computed score and its
 * contributing factors are persisted on the company row (FR-CI-02 main flow:
 * "Score and its contributing factors are stored and surfaced on the profile").
 */

export interface HealthScoreFactors {
  growth: number;
  hiring: number;
  funding: number;
  techAdoption: number;
  leadershipStability: number;
}

export interface HealthScoreInputs extends HealthScoreFactors {}

export interface HealthScoreResult {
  overall: number;
  score: number;
  factors: HealthScoreFactors;
  suffix: "score";
}

export const HEALTH_SCORE_WEIGHTS = {
  growth: 0.25,
  hiring: 0.2,
  funding: 0.2,
  techAdoption: 0.15,
  leadershipStability: 0.2,
} as const;

/** Clamp a raw score into 0–100. */
function clamp(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

/**
 * Compute the overall health score from the five factor scores.
 * Returns both the weighted overall score and the per-factor breakdown
 * that is surfaced to the user (FR-CI-02 acceptance: contributing factors
 * viewable by the user).
 */
export function computeHealthScore(inputs: HealthScoreInputs): HealthScoreResult {
  const factors: HealthScoreFactors = {
    growth: clamp(inputs.growth),
    hiring: clamp(inputs.hiring),
    funding: clamp(inputs.funding),
    techAdoption: clamp(inputs.techAdoption),
    leadershipStability: clamp(inputs.leadershipStability),
  };

  const overall = clamp(
    factors.growth * HEALTH_SCORE_WEIGHTS.growth +
      factors.hiring * HEALTH_SCORE_WEIGHTS.hiring +
      factors.funding * HEALTH_SCORE_WEIGHTS.funding +
      factors.techAdoption * HEALTH_SCORE_WEIGHTS.techAdoption +
      factors.leadershipStability * HEALTH_SCORE_WEIGHTS.leadershipStability,
  );

  return { overall, score: overall, factors, suffix: "score" };
}

/**
 * Derive factor scores from raw, company-scoped intelligence signals.
 *
 * `facts`   — approved knowledge facts for the subject (company)
 * `events`  — timeline events for the subject (company)
 * `techStack` — recorded technology stack (breadth driver for adoption)
 *
 * Baseline = 50 (a company with minimal data scores neutral, not zero).
 * Absence of signals keeps a factor near-neutral; strong signals push it up,
 * while recent disruptive leadership events push stability down.
 */
export interface HealthScoreRawInput {
  facts: Array<{ category: string; value: string | null; confidenceScore: number | null }>;
  events: Array<{ category: string; title: string; eventDate: Date | null }>;
  techStack: string[];
  employeeCount: number | null;
}

export function scoreHealthFactors(raw: HealthScoreRawInput): HealthScoreFactors {
  const facts = raw.facts ?? [];
  const events = raw.events ?? [];
  const techStack = raw.techStack ?? [];
  const now = Date.now();

  // ── Funding (funding rounds + financial events) ────────────────────────
  const fundingFacts = facts.filter((f) =>
    /funding|revenue|valuation|ipo|earnings/.test(f.category),
  ).length;
  const financialEvents = events.filter((e) => e.category === "financial").length;
  const funding =
    40 + fundingFacts * 8 + financialEvents * 6 + (techStack.length > 0 ? 8 : 0);

  // ── Hiring (workforce events + hiring facts) ───────────────────────────
  const hiringFacts = facts.filter((f) =>
    /hiring|headcount|workforce|hires/.test(f.category),
  ).length;
  const workforceEvents = events.filter((e) =>
    ["workforce", "ai_detected"].includes(e.category),
  ).length;
  const hiring =
    40 + hiringFacts * 9 + workforceEvents * 7 + (raw.employeeCount ? 6 : 0);

  // ── Tech adoption (stack breadth + technology events) ──────────────────
  const techFacts = facts.filter((f) =>
    /tech|adoption|stack|cloud/.test(f.category),
  ).length;
  const techEvents = events.filter((e) => e.category === "technology").length;
  const adoption = Math.min(
    55 + Math.min(techStack.length, 8) * 5 + techFacts * 6 + techEvents * 7,
    100,
  );

  // ── Growth (revenue/employee trajectory) ───────────────────────────────
  const growthFacts = facts.filter((f) =>
    /revenue|growth|employee_count|arr|expansion/.test(f.category),
  ).length;
  const growthEvents = events.filter((e) =>
    ["financial", "product", "corporate"].includes(e.category),
  ).length;
  const growth =
    40 + growthFacts * 10 + growthEvents * 5 + (raw.employeeCount ? 5 : 0);

  // ── Leadership stability (recent leadership moves reduce stability) ────
  const leadershipEvents = events.filter((e) => e.category === "leadership");
  const recentMoves = leadershipEvents.filter((e) => {
    if (!e.eventDate) return false;
    return now - e.eventDate.getTime() < 365 * 24 * 60 * 60 * 1000;
  }).length;
  const leadershipMoves = facts.filter((f) =>
    /leadership|ceo|executive|joined|departed/.test(f.category),
  ).length;
  const stability = Math.max(
    20,
    88 - recentMoves * 18 - leadershipMoves * 6,
  );

  return {
    growth: clamp(growth),
    hiring: clamp(hiring),
    funding: clamp(funding),
    techAdoption: clamp(adoption),
    leadershipStability: clamp(stability),
  };
}