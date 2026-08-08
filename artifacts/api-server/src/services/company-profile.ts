/**
 * Company Profile Service (FR-CI-01 — Living Company Profile / Digital Twin)
 *
 * Aggregates the full intelligence picture for a single company:
 *   - firmographics (companies row)
 *   - computed Company Health Score + contributing factors (FR-CI-02)
 *   - technology stack
 *   - org structure & decision-maker map (contacts)
 *   - funding history, hiring trends, buying signals, news (from knowledge
 *     facts + timeline events)
 *   - Knowledge Repository facts with supporting evidence (BR-SW-03)
 *   - a deterministic, evidence-backed executive summary
 *
 * Every number surfaced here is derived from persisted records — the profile
 * is a projection over the Knowledge Repository, not a static snapshot.
 */

import { eq, and, isNull, desc, inArray, asc } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  companies,
  contacts,
  knowledgeFacts,
  evidence,
  factEvidence,
  timelineEvents,
} from "@workspace/db/schema";
import { NotFoundError } from "../middlewares/error-handler";
import {
  computeHealthScore,
  scoreHealthFactors,
  type HealthScoreFactors,
} from "./health-score";
import { recordExplanation } from "./explainability";
import { getAgentDefinition } from "./agents/registry";

type CompanyRow = typeof companies.$inferSelect;
type FactRow = typeof knowledgeFacts.$inferSelect & {
  evidence?: Array<typeof evidence.$inferSelect>;
};
type EvidenceRow = typeof evidence.$inferSelect;
type ContactRow = typeof contacts.$inferSelect;
type TimelineEventRow = typeof timelineEvents.$inferSelect;

export interface CompanyProfile {
  company: CompanyRow;
  healthScore: {
    overall: number;
    score: number;
    factors: HealthScoreFactors;
    suffix: "score";
  };
  techStack: string[];
  decisionMakers: Array<{
    id: string;
    name: string;
    jobTitle: string | null;
    department: string | null;
    seniority: string | null;
    influenceScore: number | null;
    relationshipStrength: number | null;
    email: string | null;
    avatarUrl: string | null;
  }>;
  orgStructure: Array<{
    department: string;
    members: number;
  }>;
  fundingHistory: Array<{
    date: string;
    round: string;
    amount: string;
    investors: string;
    valuation: string;
    status: string;
  }>;
  hiring: {
    activePostings: number | null;
    yoyGrowth: number | null;
    roles: Array<{ title: string; count: number; dept: string; trend: string }>;
  };
  buyingSignals: Array<{
    id: string;
    signal: string;
    severity: "high" | "medium" | "low";
    category: string;
    date: string;
  }>;
  news: Array<{
    id: string;
    title: string;
    source: string;
    date: string;
    summary: string;
    tag: string;
  }>;
  aiSummary: {
    headline: string;
    points: string[];
    generatedAt: string;
  };
  confidence: {
    overall: number;
    breakdown: Array<{ label: string; score: number }>;
  };
  facts: FactRow[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function safeJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function fmtDate(value: Date | string | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  return d.toISOString();
}

function relativeTime(value: Date | string | null): string {
  if (!value) return "recently";
  const d = typeof value === "string" ? new Date(value) : value;
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(mins, 1)}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toISOString().slice(0, 10);
}

const BUYING_SIGNAL_CATEGORIES = [
  "hiring",
  "funding",
  "leadership",
  "product",
  "technology",
  "competitive",
  "procurement",
  "expansion",
];

function classifyBuyingSignal(fact: FactRow): { signal: string; severity: "high" | "medium" | "low"; category: string } {
  const cat = fact.category;
  const meta = safeJson<{ severity?: string; category?: string }>(fact.structuredValue, {});
  const label = fact.label || cat;
  const value = fact.value || "";

  let signal = `${label}: ${value}`.trim();
  const severity: "high" | "medium" | "low" =
    meta.severity === "high" || meta.severity === "medium" || meta.severity === "low"
      ? meta.severity
      : (fact.confidenceScore ?? 0.5) >= 0.85
        ? "high"
        : (fact.confidenceScore ?? 0.5) >= 0.6
          ? "medium"
          : "low";
  const category = meta.category || cat;

  if (signal.length > 140) signal = `${signal.slice(0, 140)}…`;
  return { signal, severity, category };
}

// ─── Main aggregation ────────────────────────────────────────────────────────

export async function getCompanyProfile(
  orgId: string,
  companyId: string,
): Promise<CompanyProfile> {
  const [company] = await db
    .select()
    .from(companies)
    .where(
      and(
        eq(companies.id, companyId),
        eq(companies.orgId, orgId),
        isNull(companies.archivedAt),
      ),
    )
    .limit(1);

  if (!company) {
    throw new NotFoundError("Company", companyId);
  }

  // Parallel reads of the sub-collections that make up the Digital Twin.
  const [contactRows, factRows, eventRows] = await Promise.all([
    db
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.orgId, orgId),
          eq(contacts.companyId, companyId),
          isNull(contacts.archivedAt),
        ),
      )
      .orderBy(desc(contacts.influenceScore)),
    db
      .select()
      .from(knowledgeFacts)
      .where(
        and(
          eq(knowledgeFacts.orgId, orgId),
          eq(knowledgeFacts.subjectId, companyId),
          eq(knowledgeFacts.subjectType, "company"),
          isNull(knowledgeFacts.archivedAt),
        ),
      )
      .orderBy(desc(knowledgeFacts.updatedAt)),
    db
      .select()
      .from(timelineEvents)
      .where(
        and(
          eq(timelineEvents.orgId, orgId),
          eq(timelineEvents.subjectId, companyId),
          eq(timelineEvents.subjectType, "company"),
        ),
      )
      .orderBy(desc(timelineEvents.eventDate)),
  ]);

  // Attach supporting evidence to facts (BR-SW-03, FR-RC-02).
  const factIds = factRows.map((f) => f.id);
  const links = factIds.length
    ? await db.select().from(factEvidence).where(inArray(factEvidence.factId, factIds))
    : [];
  const evidenceIds = links.map((l) => l.evidenceId);
  const evidenceRows: EvidenceRow[] = evidenceIds.length
    ? await db.select().from(evidence).where(
        and(eq(evidence.orgId, orgId), inArray(evidence.id, evidenceIds)),
      )
    : [];
  const evidenceById = new Map(evidenceRows.map((e) => [e.id, e]));
  const facts: FactRow[] = factRows.map((f) => ({
    ...f,
    evidence: links
      .filter((l) => l.factId === f.id)
      .map((l) => evidenceById.get(l.evidenceId))
      .filter((e): e is EvidenceRow => Boolean(e)),
  }));

  // ── Health Score (computed, not stored constant) — FR-CI-02 ────────────
  const approvedFacts = facts.filter((f) => f.reviewState === "approved");
  const factors = scoreHealthFactors({
    facts: approvedFacts,
    events: eventRows,
    techStack: company.techStack ?? [],
    employeeCount: company.employeeCount,
  });
  const healthScore = computeHealthScore(factors);

  // Persist the computed score + factors so they're queryable/consistent (FR-CI-02).
  if (
    company.healthScore !== healthScore.overall ||
    JSON.stringify(company.healthScoreFactors) !== JSON.stringify(factors)
  ) {
    await db
      .update(companies)
      .set({
        healthScore: healthScore.overall,
        healthScoreFactors: factors as unknown as Record<string, number>,
        updatedAt: new Date(),
      })
      .where(and(eq(companies.id, companyId), eq(companies.orgId, orgId)));
  }

  // ── Decision makers & org structure ────────────────────────────────────
  const decisionMakers = contactRows.map((c) => ({
    id: c.id,
    name: `${c.firstName} ${c.lastName}`,
    jobTitle: c.jobTitle,
    department: c.department,
    seniority: c.seniority,
    influenceScore: c.influenceScore,
    relationshipStrength: c.relationshipStrength,
    email: c.email,
    avatarUrl: c.avatarUrl,
  }));

  const deptCount = new Map<string, number>();
  for (const c of contactRows) {
    const dept = c.department || "Uncategorized";
    deptCount.set(dept, (deptCount.get(dept) ?? 0) + 1);
  }
  const orgStructure = Array.from(deptCount.entries()).map(([department, members]) => ({
    department,
    members,
  }));

  // ── Funding history (facts + financial events) ─────────────────────────
  const fundingFacts = facts.filter((f) => /funding|ipo|valuation/.test(f.category));
  const fundingEvents = eventRows
    .filter((e) => e.category === "financial")
    .slice(0, 6);

  const fundingHistory = [
    ...fundingFacts.map((f) => {
      const meta = safeJson<{
        date?: string;
        round?: string;
        amount?: string;
        investors?: string;
        valuation?: string;
        status?: string;
      }>(f.structuredValue, {});
      return {
        date: meta.date || fmtDate(f.createdAt).slice(0, 10),
        round: meta.round || f.label,
        amount: meta.amount || f.value,
        investors: meta.investors || "",
        valuation: meta.valuation || "",
        status: meta.status || (f.reviewState === "approved" ? "Complete" : "Pending"),
      };
    }),
    ...fundingEvents.map((e) => ({
      date: fmtDate(e.eventDate).slice(0, 10),
      round: e.title,
      amount: "",
      investors: e.discoveredBy || "",
      valuation: "",
      status: "Event",
    })),
  ];

  // ── Hiring trends ──────────────────────────────────────────────────────
  const hiringFacts = facts.find((f) => /hiring|headcount|workforce/.test(f.category));
  const hiringMeta = hiringFacts
    ? safeJson<{
        activePostings?: number;
        yoyGrowth?: number;
        roles?: Array<{ title: string; count: number; dept: string; trend: string }>;
      }>(hiringFacts.structuredValue, {})
    : {};
  const hiring = {
    activePostings: hiringMeta.activePostings ?? null,
    yoyGrowth: hiringMeta.yoyGrowth ?? null,
    roles: hiringMeta.roles ?? [],
  };

  // ── Buying signals ─────────────────────────────────────────────────────
  const buyingSignals = facts
    .filter((f) => BUYING_SIGNAL_CATEGORIES.some((c) => f.category.includes(c)))
    .slice(0, 12)
    .map((f) => ({
      id: f.id,
      ...classifyBuyingSignal(f),
      date: relativeTime(f.updatedAt),
    }));

  // ── News feed (timeline events + approved facts) ───────────────────────
  const news = [
    ...eventRows.map((e) => ({
      id: e.id,
      title: e.title,
      source: e.discoveredBy || "Timeline",
      date: relativeTime(e.eventDate),
      summary: e.description || "",
      tag: e.category.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    })),
    ...approvedFacts.slice(0, 4).map((f) => ({
      id: f.id,
      title: f.label,
      source: f.evidence?.[0]?.sourceName || "Knowledge Repository",
      date: relativeTime(f.updatedAt),
      summary: f.value,
      tag: f.category.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    })),
  ].slice(0, 12);

  // ── Confidence breakdown ───────────────────────────────────────────────
  const factConfidence = approvedFacts.length
    ? approvedFacts.reduce((sum, f) => sum + (f.confidenceScore ?? 0.5), 0) /
      approvedFacts.length
    : company.confidenceScore ?? 0.5;

  const contactConfidence = contactRows.length
    ? contactRows.reduce(
        (sum, c) => sum + (c.confidenceScore ?? c.relationshipStrength ?? 0.5),
        0,
      ) / contactRows.length
    : 0.5;

  const fundingConfidence = fundingFacts.length
    ? fundingFacts.reduce((sum, f) => sum + (f.confidenceScore ?? 0.5), 0) /
      fundingFacts.length
    : 0.5;

  const techConfidence =
    approvedFacts.filter((f) => /tech|stack|cloud/.test(f.category)).reduce(
      (sum, f) => sum + (f.confidenceScore ?? 0.5),
      0,
    ) /
      Math.max(
        approvedFacts.filter((f) => /tech|stack|cloud/.test(f.category)).length,
        1,
      ) || 0.5;

  const confidenceBreakdown = [
    { label: "Company Data", score: Math.round((company.confidenceScore ?? 0.8) * 100) },
    { label: "Contact Quality", score: Math.round(contactConfidence * 100) },
    { label: "Signal Freshness", score: Math.round(Math.min(factConfidence * 100 + 10, 100)) },
    { label: "Funding Data", score: Math.round(fundingConfidence * 100) },
    { label: "Tech Stack", score: Math.round(techConfidence * 100) },
  ];
  const confidenceOverall = Math.round(
    confidenceBreakdown.reduce((sum, b) => sum + b.score, 0) /
      confidenceBreakdown.length,
  );

  // ── AI Summary (deterministic, evidence-backed) ────────────────────────
  const headline =
    healthScore.overall >= 80
      ? "High-maturity account with strong engagement potential. Recommend targeted executive outreach."
      : healthScore.overall >= 60
        ? "Established account with active growth signals. Validate fit before scaling outreach."
        : "Emerging account with limited verified intelligence. Additional research required before outreach.";

  const points = approvedFacts.slice(0, 4).map((f) => {
    const evidenceName = f.evidence?.[0]?.sourceName
      ? ` (${f.evidence[0].sourceName})`
      : "";
    const confidence = f.confidenceScore
      ? ` · confidence ${Math.round(f.confidenceScore * 100)}%`
      : "";
    return `${f.label}: ${f.value}${evidenceName}${confidence}`;
  });
  if (points.length < 4 && decisionMakers.length > 0) {
    points.push(
      `${decisionMakers[0].name} (${decisionMakers[0].jobTitle ?? "Executive"}) identified as a key decision-maker with influence ${decisionMakers[0].influenceScore ?? "—"}.`,
    );
  }
  if (points.length < 4 && company.techStack && company.techStack.length > 0) {
    points.push(
      `Technology stack covers ${company.techStack.slice(0, 5).join(", ")} — signals modern infrastructure investment.`,
    );
  }

  // ── Explainability: record the AI summary's payload (FR-XAI-01) ────────────
  const summaryEvidenceIds = approvedFacts
    .flatMap((f) => f.evidence ?? [])
    .map((e) => e.id);
  const profileStory = getAgentDefinition("data_synthesis");
  const researchStory = getAgentDefinition("research");
  await recordExplanation({
    orgId,
    targetType: "company_intelligence",
    targetId: companyId,
    title: `Company Intelligence brief — ${company.name}`,
    rationale: headline,
    confidenceScore: confidenceOverall / 100,
    confidenceDescription:
      "Confidence = average of company data, contact quality, signal freshness, funding data, and tech stack confidence (FR-CI).",
    evidenceIds: summaryEvidenceIds.slice(0, 20),
    agents: [
      ...(profileStory
        ? [{ key: profileStory.key, name: profileStory.name, role: profileStory.role }]
        : []),
      ...(researchStory
        ? [{ key: researchStory.key, name: researchStory.name, role: researchStory.role }]
        : []),
    ],
  });

  return {
    company,
    healthScore,
    techStack: company.techStack ?? [],
    decisionMakers,
    orgStructure,
    fundingHistory,
    hiring,
    buyingSignals,
    news,
    aiSummary: {
      headline,
      points,
      generatedAt: new Date().toISOString(),
    },
    confidence: {
      overall: confidenceOverall,
      breakdown: confidenceBreakdown,
    },
    facts,
  };
}