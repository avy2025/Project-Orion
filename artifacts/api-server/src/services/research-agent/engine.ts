/**
 * Research Engine — evidence gathering & synthesis (UC-01, SRS §5.3 FR-RC, SRS §9.9/§9.10)
 *
 * The deterministic engine always runs first: it gathers real evidence from the
 * Knowledge Repository (companies, contacts, approved facts, evidence, timeline,
 * relationship graph) and synthesizes findings grounded in that data (BR-SW-03
 * evidence attribution). If an LLM provider is configured it is called with
 * tool-use to enrich/expand findings; otherwise the deterministic path is used.
 *
 * Each synthesized finding is persisted as an Evidence + KnowledgeFact pair
 * (discovered state) linked to the session via investigationId, with a
 * confidence score computed per SRS §9.9. Contradictions against existing
 * approved facts are flagged (FR-RC-04 / UC-01-F2) — never silently overwritten.
 */

import { eq, and, isNull, inArray, asc } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  companies,
  contacts,
  knowledgeFacts,
  evidence,
  factEvidence,
  timelineEvents,
  relationshipEdges,
} from "@workspace/db/schema";
import type { ResearchPlan } from "./plans";
import { getResearchPlan } from "./plans";
import { callLlmResearch, callGeminiSynthesis, getGeminiApiKey } from "./llm";
import { shouldTriggerGeminiSynthesis } from "./gemini-synthesis";
import { routeProviderRequest } from "./providers/provider-registry";
import { logProviderCall } from "./providers/call-log";
import type { TavilySearchItem } from "./providers/tavily-search-provider";
import type { WebEvidenceItem } from "./web";
import { createNotification } from "../notifications/service";
import type {
  ResearchPlanType,
  ResearchSessionState,
  ResearchFinding,
  EvidenceView,
  SourceView,
  FactView,
  ConfidenceView,
  ContradictionView,
  AgentActivity,
  SessionEvent,
} from "./types";

interface EvidenceSeed {
  id: string;
  factId: string;
  category: string;
  factLabel: string;
  factValue: string;
  sourceName: string;
  sourceUrl: string | null;
  sourceType: string;
  snippet: string;
  sourceDate: string | null;
  reliability: number;
  factConfidence: number | null;
  /** Registry key of the provider that produced this seed, if externally fetched. */
  providerName?: string | null;
  /** Verbatim provider payload (ProviderEnvelope.rawResponse) — preserved untouched into storage. */
  rawResponse?: unknown;
  /** ISO timestamp of when the provider was fetched. */
  fetchedAt?: string | null;
}

interface CompanyContext {
  name: string;
  industry: string | null;
  employeeCount: number | null;
  annualRevenue: string | null;
  techStack: string[];
  description: string | null;
  healthScore: number | null;
}

export interface EngineResult {
  state: ResearchSessionState;
  /** persisted fact ids (one per finding) for the approve flow */
  factIds: string[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Build a deterministic "evidence pool" from the real Knowledge Repository. */
async function collectEvidence(
  orgId: string,
  companyId: string,
): Promise<{ pool: EvidenceSeed[]; context: CompanyContext | null; contacts: typeof contacts.$inferSelect[] }> {
  const [company] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.id, companyId), eq(companies.orgId, orgId), isNull(companies.archivedAt)))
    .limit(1);

  const contactRows = await db
    .select()
    .from(contacts)
    .where(and(eq(contacts.companyId, companyId), eq(contacts.orgId, orgId), isNull(contacts.archivedAt)))
    .orderBy(asc(contacts.createdAt));

  // Approved facts + their evidence
  const facts = await db
    .select()
    .from(knowledgeFacts)
    .where(
      and(
        eq(knowledgeFacts.orgId, orgId),
        eq(knowledgeFacts.subjectType, "company"),
        eq(knowledgeFacts.subjectId, companyId),
        isNull(knowledgeFacts.archivedAt),
        eq(knowledgeFacts.reviewState, "approved"),
      ),
    );

  if (facts.length === 0) {
    return {
      pool: [],
      context: company
        ? {
            name: company.name,
            industry: company.industry,
            employeeCount: company.employeeCount,
            annualRevenue: company.annualRevenue,
            techStack: company.techStack ?? [],
            description: company.description,
            healthScore: company.healthScore,
          }
        : null,
      contacts: contactRows,
    };
  }

  const links = await db
    .select()
    .from(factEvidence)
    .where(inArray(factEvidence.factId, facts.map((f) => f.id)));

  const evidenceIds = [...new Set(links.map((l) => l.evidenceId))];
  const evidenceRows =
    evidenceIds.length > 0
      ? await db
          .select()
          .from(evidence)
          .where(and(eq(evidence.orgId, orgId), inArray(evidence.id, evidenceIds), isNull(evidence.archivedAt)))
      : [];

  const evidenceById = new Map(evidenceRows.map((e) => [e.id, e]));

  const pool: EvidenceSeed[] = [];
  for (const f of facts) {
    const linked = links.filter((l) => l.factId === f.id);
    for (const l of linked) {
      const ev = evidenceById.get(l.evidenceId);
      if (!ev) continue;
      pool.push({
        id: ev.id,
        factId: f.id,
        category: f.category,
        factLabel: f.label,
        factValue: f.value,
        sourceName: ev.sourceName ?? "Knowledge Repository",
        sourceUrl: ev.sourceUrl,
        sourceType: ev.sourceType,
        snippet: ev.content ?? f.value,
        sourceDate: ev.sourceDate?.toISOString() ?? null,
        reliability: (ev.reliabilityScore ?? f.confidenceScore ?? 0.5) * 100,
        factConfidence: f.confidenceScore != null ? f.confidenceScore * 100 : 70,
        providerName: ev.providerName,
      });
    }
  }

  return {
    pool,
    context: company
      ? {
          name: company.name,
          industry: company.industry,
          employeeCount: company.employeeCount,
          annualRevenue: company.annualRevenue,
          techStack: company.techStack ?? [],
          description: company.description,
          healthScore: company.healthScore,
        }
      : null,
    contacts: contactRows,
  };
}

/** Fetch recent timeline events for the company (for Sources + context). */
async function collectTimeline(orgId: string, companyId: string): Promise<typeof timelineEvents.$inferSelect[]> {
  return db
    .select()
    .from(timelineEvents)
    .where(
      and(
        eq(timelineEvents.orgId, orgId),
        eq(timelineEvents.subjectType, "company"),
        eq(timelineEvents.subjectId, companyId),
      ),
    )
    .orderBy(asc(timelineEvents.eventDate))
    .limit(20);
}

/** Per SRS §9.9: confidence = evidence reliability + fact verification, minus contradiction penalty. */
function computeConfidence(seed: EvidenceSeed, penalized: boolean): number {
  let score = Math.round(seed.reliability * 0.6 + (seed.factConfidence ?? 70) * 0.4);
  if (penalized) score = Math.max(0, score - 25);
  return Math.max(35, Math.min(99, score));
}

function sourceTypeLabel(type: string): string {
  switch (type) {
    case "public_filing":
      return "Regulatory Filing";
    case "web_scrape":
      return "Web Scrape";
    case "api_provider":
      return "API Provider";
    case "ai_research":
      return "AI Research";
    case "crm_sync":
      return "CRM Sync";
    case "user_input":
      return "User Input";
    default:
      return "Source";
  }
}

function relevanceFrom(confidence: number): "high" | "medium" | "low" {
  if (confidence >= 85) return "high";
  if (confidence >= 65) return "medium";
  return "low";
}

/**
 * Run the engine for one plan + company, returning the full session state
 * projection plus the persisted fact ids. `setStatus` lets the runner report
 * live progress as the (sub)agents work.
 */
export async function runEngine(input: {
  orgId: string;
  userId: string | null;
  companyId: string | null;
  companyName?: string | null;
  planType: ResearchPlanType;
  title: string;
  objective: string;
  query?: string | null;
  investigationId: string;
  onStatus?: (agents: AgentActivity[], events: SessionEvent[], progress: number) => Promise<void> | void;
}): Promise<EngineResult> {
  const { orgId, userId, companyId, companyName, planType, title, objective, investigationId } = input;
  const plan: ResearchPlan = getResearchPlan(planType);

  const events: SessionEvent[] = [];
  const sourceMap = new Map<string, SourceView>();
  const evidenceViews: EvidenceView[] = [];
  const facts: FactView[] = [];
  const contradictions: ContradictionView[] = [];
  const breakdown: Array<{ label: string; score: number }> = [];
  const persistedFactIds: string[] = [];
  /** Provider coverage tracking for the Gemini synthesis trigger. */
  const contributingProviders: Set<string> = new Set();
  let apolloReturnedEmpty = false;
  let wikipediaThin = false;
  const agents: AgentActivity[] = plan.threads.map((t) => ({
    name: t.agentName,
    task: t.task,
    status: "queued",
    progress: 0,
    duration: "0s",
  }));

  const pushEvent = (event: string, detail: string, type: SessionEvent["type"]) => {
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    events.push({ time, event, detail, type });
  };

  pushEvent("Research Session Started", `${title} · plan: ${plan.label}`, "session");

  const started = Date.now();
  const emit = async (progress: number, agentsNow = agents) => {
    if (input.onStatus) {
      await input.onStatus(agentsNow, events, progress);
    }
  };

  // Phase 1: Web Intelligence Agent — gather live web/API signals.
  agents[0].status = "running";
  await emit(12);
  await sleep(600);
  pushEvent("Web Intelligence Agent", "Scanning news, social, funding, and job sources", "agent");

  let pool: EvidenceSeed[];
  let context: CompanyContext | null;
  let contactsRows: typeof contacts.$inferSelect[];
  let timeline: typeof timelineEvents.$inferSelect[];

  if (!companyId) {
    // Free-form / topic research without a seeded company — no evidence pool.
    pool = [];
    context = null;
    contactsRows = [];
    timeline = [];
  } else {
    ({ pool, context, contacts: contactsRows } = await collectEvidence(orgId, companyId));
    timeline = await collectTimeline(orgId, companyId);
  }

  // Live web evidence (free Wikipedia API + Apollo Organization Enrichment) —
  // enables researching ANY company, even ones absent from the Knowledge
  // Repository (PRD §10.3 web intelligence). Every registered "company"
  // provider runs alongside the others; each envelope's seeds are tagged with
  // their own providerName so both sources land in the same pool and the
  // contradiction detector sees them together.
  const queryFallback = input.query && input.query.trim().length <= 80 ? input.query : null;
  const targetName = context?.name ?? companyName ?? queryFallback;
  if (targetName) {
    const envelopes = await routeProviderRequest({ type: "company", query: targetName });
    const gatheredSeeds: EvidenceSeed[] = [];
    for (const envelope of envelopes) {
      // Log provider call for cost tracking (Phase 6).
      await logProviderCall({
        orgId,
        investigationId,
        providerName: envelope.providerName,
        callType: envelope.callType ?? "lookup",
        creditCost: envelope.creditCost ?? null,
      });
      const items = envelope.data as WebEvidenceItem[];
      // Track provider coverage for Gemini synthesis trigger decisions FIRST,
      // before the empty-items short-circuit so "thin coverage" is detected.
      if (envelope.providerName === "apollo") apolloReturnedEmpty = !items || items.length === 0;
      if (envelope.providerName === "wikipedia") wikipediaThin = !items || items.length === 0;
      if (!items || items.length === 0) continue;
      contributingProviders.add(envelope.providerName);
      for (const [i, w] of items.entries()) {
        gatheredSeeds.push({
          id: `web-${envelope.providerName}-${investigationId.slice(0, 8)}-${i}`,
          factId: "",
          category: w.category,
          factLabel: w.factLabel,
          factValue: w.factValue,
          sourceName: w.sourceName,
          sourceUrl: w.sourceUrl,
          sourceType: "web_scrape",
          snippet: w.snippet,
          sourceDate: new Date().toISOString(),
          reliability: w.reliability * 100,
          factConfidence: w.reliability * 100,
          providerName: envelope.providerName,
          rawResponse: envelope.rawResponse,
          fetchedAt: envelope.fetchedAt,
        });
      }
    }
    if (gatheredSeeds.length > 0) {
      pool = [...gatheredSeeds, ...pool];
      if (!context) {
        const overviewItem = gatheredSeeds.find((s) => s.factLabel === "Overview");
        context = {
          name: targetName,
          industry: null,
          employeeCount: null,
          annualRevenue: null,
          techStack: [],
          description: overviewItem?.snippet.slice(0, 240) ?? null,
          healthScore: null,
        };
      }
      pushEvent(
        "Web Intelligence Agent",
        `Gathered ${gatheredSeeds.length} live evidence record(s) from ${[...contributingProviders].join(" + ")} for "${targetName}"`,
        "data",
      );
    }
  }

  // Recent-news layer: Tavily Search (topic:"news") runs alongside the company
  // fan-out above in the same Phase-1 pass, so a session gathers background +
  // structured firmographics + recency together (PRD §10.3 web intelligence).
  // Fail-silent by contract: with TAVILY_API_KEY unset or the monthly credit
  // pool exhausted this returns an empty envelope and the session proceeds on
  // Wikipedia/Apollo alone.
  if (targetName) {
    const newsEnvelopes = await routeProviderRequest({ type: "news", query: targetName });
    const newsSeeds: EvidenceSeed[] = [];
    const contributingNewsProviders: string[] = [];
    for (const envelope of newsEnvelopes) {
      // Log provider call for cost tracking (Phase 6).
      await logProviderCall({
        orgId,
        investigationId,
        providerName: envelope.providerName,
        callType: envelope.callType ?? "basic",
        creditCost: envelope.creditCost ?? null,
      });
      const items = envelope.data as TavilySearchItem[];
      if (!items || items.length === 0) continue;
      contributingNewsProviders.push(envelope.providerName);
      items.forEach((item, i) => {
        let sourceHost = "Web";
        try {
          sourceHost = new URL(item.url).hostname.replace(/^www\./, "") || "Web";
        } catch {
          /* keep fallback label */
        }
        newsSeeds.push({
          id: `web-${envelope.providerName}-${investigationId.slice(0, 8)}-${i}`,
          factId: "",
          // News articles don't map cleanly to one plan category; "expansion"
          // is present in every predefined plan's threads so these seeds are
          // guaranteed to persist without inventing new categories here.
          category: "expansion",
          factLabel: "Recent News",
          factValue: item.title,
          sourceName: sourceHost,
          sourceUrl: item.url,
          sourceType: "web_scrape",
          snippet: item.snippet.slice(0, 400),
          // Real publish date when Tavily supplied one — never defaulted to
          // fetch time; missing dates stay null downstream.
          sourceDate: item.publishedAt,
          reliability: 60,
          factConfidence: 60,
          providerName: envelope.providerName,
          rawResponse: envelope.rawResponse,
          fetchedAt: envelope.fetchedAt,
        });
      });
    }
    if (newsSeeds.length > 0) {
      pool = [...newsSeeds, ...pool];
      pushEvent(
        "Web Intelligence Agent",
        `Gathered ${newsSeeds.length} recent news article(s) from ${contributingNewsProviders.join(" + ")} for "${targetName}"`,
        "data",
      );
    }
  }

  for (const ev of timeline.slice(0, 12)) {
    const key = ev.category;
    if (!sourceMap.has(key)) {
      sourceMap.set(key, {
        name: key.charAt(0).toUpperCase() + key.slice(1).replace("_", " "),
        type: "Timeline",
        records: 0,
        status: "live",
        sync: "1min",
      });
    }
  }
  const timelineSourceCount = sourceMap.size;

  agents[0].status = "complete";
  agents[0].progress = 100;
  agents[0].duration = `${Math.round((Date.now() - started) / 1000)}s`;
  await emit(30);
  await sleep(400);

  // Phase 2: Data Synthesis Agent — synthesize findings from evidence.
  agents[1].status = "running";
  pushEvent("Data Synthesis Agent", "Synthesizing evidence into structured findings", "agent");
  await emit(38);

  const findings: ResearchFinding[] = [];
  let findingIndex = 0;
  const processedSeedIds = new Set<string>();

  // Deterministic findings from the real evidence pool, grouped by plan thread.
  // Each seed is persisted at most once: once a thread claims a seed (by
  // category match or the empty-categories catch-all), subsequent threads skip it.
  for (let ti = 0; ti < plan.threads.length; ti++) {
    const thread = plan.threads[ti];
    const matched = pool.filter(
      (s) =>
        !processedSeedIds.has(s.id) &&
        (thread.categories.length === 0 || thread.categories.includes(s.category)),
    );

    if (matched.length === 0) {
      // Try a non-pool fallback: infer a finding from the objective even with no category match.
      if (ti === plan.threads.length - 1 && pool.length > 0 && planType === "custom") {
        const seed = pool.find((s) => !processedSeedIds.has(s.id)) ?? pool[findingIndex % pool.length];
        findings.push(buildFinding(seed, thread, findingIndex++, investigationId, plan));
      }
      agents[ti].status = "complete";
      agents[ti].progress = 100;
      continue;
    }

    for (const seed of matched) {
      processedSeedIds.add(seed.id);
      const conflict = companyId
        ? await findConflictingFact(orgId, companyId, seed.category, seed.factValue)
        : null;

      // Cross-provider conflict: same factLabel/category, different provider, different value.
      const crossConflict = findCrossProviderConflict(findings, pool, seed);

      const hasConflict = Boolean(conflict) || Boolean(crossConflict);
      const finding = buildFinding(seed, thread, findingIndex++, investigationId, plan, hasConflict);

      // Persist the candidate finding first so the contradiction objects can
      // carry its KnowledgeFact id — the link a future trigger check needs to
      // resolve contradiction → factId → review_state in a single query.
      const factId = await persistFinding(orgId, userId, companyId, investigationId, seed);
      finding.factId = factId;
      persistedFactIds.push(factId);

      if (conflict) {
        finding.contradiction = {
          title: `Conflicting evidence for ${seed.category}`,
          detail: `"${seed.factValue}" from ${seed.sourceName} conflicts with the approved fact "${conflict.value}".`,
        };
        contradictions.push({
          title: `Conflicting evidence for ${seed.category}`,
          detail: `New evidence (${seed.sourceName}) suggests "${seed.factValue}", conflicting with the existing approved fact "${conflict.value}".`,
          category: seed.category,
          label: conflict.label,
          candidateValue: seed.factValue,
          existingValue: conflict.value,
          existingFactId: conflict.id,
          factId,
        });
        // Notification Center (FR-NOT-01): contradictions must not be hidden.
        await createNotification({
          orgId,
          type: "contradiction",
          priority: "high",
          title: `Conflicting evidence for ${seed.category}`,
          body: `New evidence (${seed.sourceName}) suggests "${seed.factValue}", conflicting with the approved fact "${conflict.value}".`,
          suggestedAction: "Review before committing the new finding.",
          entityType: "research_session",
          entityId: investigationId,
          link: `/research/${investigationId}`,
        });
      }
      if (crossConflict) {
        finding.contradiction = {
          title: `Cross-provider disagreement for ${seed.category}`,
          detail: `"${seed.factValue}" from ${seed.providerName} disagrees with "${crossConflict.factValue}" from ${crossConflict.providerName}. Both sources are persisted for review.`,
        };
        contradictions.push({
          title: `Cross-provider disagreement for ${seed.category}`,
          detail: `${seed.providerName} suggests "${seed.factValue}", while ${crossConflict.providerName} reports "${crossConflict.factValue}". Both are retained for human review.`,
          category: seed.category,
          label: seed.factLabel,
          candidateValue: seed.factValue,
          existingValue: crossConflict.factValue,
          existingFactId: null,
          factId,
        });
        await createNotification({
          orgId,
          type: "contradiction",
          priority: "high",
          title: `Cross-provider disagreement: ${seed.factLabel}`,
          body: `${seed.providerName} ("${seed.factValue}") disagrees with ${crossConflict.providerName} ("${crossConflict.factValue}"). Both retained for review.`,
          suggestedAction: "Compare both sources and resolve the conflict.",
          entityType: "research_session",
          entityId: investigationId,
          link: `/research/${investigationId}`,
        });
      }
      findings.push(finding);
    }
    agents[ti].status = "complete";
    agents[ti].progress = 100;
    agents[ti].duration = `${Math.round((Date.now() - started) / 1000)}s`;
    await emit(50 + Math.round(((ti + 1) / plan.threads.length) * 30));
    await sleep(400);
  }

  // Phase 3: Fact Verification Agent — compute confidence breakdown.
  agents[2].status = "running";
  pushEvent(
    "Fact Verification Agent",
    contradictions.length > 0
      ? `${contradictions.length} contradiction(s) flagged for review (FR-RC-04)`
      : "Cross-checking findings against the Knowledge Repository",
    contradictions.length > 0 ? "alert" : "agent",
  );
  await emit(84);

  // Confidence breakdown (SRS §9.9)
  const total = findings.length || 1;
  const verifiedCount = findings.filter((f) => f.confidence >= 80).length;
  const mediumCount = findings.filter((f) => f.confidence >= 60 && f.confidence < 80).length;
  const overall = Math.round(findings.reduce((s, f) => s + f.confidence, 0) / total);
  breakdown.push(
    { label: "Evidence Reliability", score: overall },
    { label: "Fact Verification", score: Math.round((verifiedCount / total) * 100) },
    { label: "Source Coverage", score: Math.round(Math.min(100, (pool.length + timelineSourceCount) * 12)) },
    { label: "Consistency", score: Math.max(0, 100 - contradictions.length * 20) },
  );

  const sources: SourceView[] = [...sourceMap.values()];
  for (const poolBySource of pool) {
    const key = poolBySource.sourceName;
    if (!sourceMap.has(key)) {
      sources.push({
        name: poolBySource.sourceName,
        type: sourceTypeLabel(poolBySource.sourceType),
        records: pool.filter((p) => p.sourceName === key).length,
        status: poolBySource.reliability >= 80 ? "live" : "stale",
        sync: "1min",
      });
    } else {
      const existing = sources.find((s) => s.name === key);
      if (existing) existing.records += 1;
    }
  }

  agents[2].status = "complete";
  agents[2].progress = 100;
  agents[2].duration = `${Math.round((Date.now() - started) / 1000)}s`;
  pushEvent(
    "Research Complete",
    `${findings.length} finding(s) · ${contradictions.length} contradiction(s) · ${pool.length} evidence records`,
    "result",
  );
  await emit(96);

  // Optional LLM enrichment — only if a provider is configured and we have context.
  let summary = null;
  if (contactAvailable(plan)) {
    const llm = await callLlmResearch({
      objective,
      companyName: context?.name ?? "the target company",
      planLabel: plan.label,
      context: buildContextString(context, pool, contactsRows),
    });
    if (llm && llm.findings.length > 0) {
      for (const lf of llm.findings) {
        pushEvent("LLM Finding", lf.title, "result");
        evidenceViews.push({
          id: `llm-${lf.title.length}-${findingIndex++}`,
          title: lf.sourceName || "LLM search result",
          snippet: lf.snippet || lf.detail,
          source: lf.sourceName || "Web search",
          date: new Date().toLocaleDateString(),
          relevance: relevanceFrom(lf.confidence),
          url: lf.sourceUrl,
        });
      }
      summary = llm.summary;
    }
  }

  if (!summary) {
    summary = buildSummary(context, findings, contradictions);
  }

  // ── Gemini Synthesis (Phase: persistent synthesis step) ──────────────────
  // This is NOT the generic LLM enrichment above. It is a selectively-triggered,
  // persisted synthesis step that reconciles unresolved contradictions.
  const geminiKey = getGeminiApiKey();
  if (geminiKey) {
    let unresolvedContradictions = contradictions.filter((c) => c.factId != null);
    if (unresolvedContradictions.length > 0) {
      const factIds = unresolvedContradictions.map((c) => c.factId!);
      const linkedFacts = await db
        .select({ id: knowledgeFacts.id, reviewState: knowledgeFacts.reviewState })
        .from(knowledgeFacts)
        .where(and(inArray(knowledgeFacts.id, factIds), isNull(knowledgeFacts.archivedAt)));
      const discovered = new Set(
        linkedFacts.filter((f) => f.reviewState === "discovered").map((f) => f.id),
      );
      unresolvedContradictions = unresolvedContradictions.filter((c) => discovered.has(c.factId!));
    }

    const explicitSynthesis = input.query?.toLowerCase().includes("synthes") ||
      input.objective.toLowerCase().includes("summar") ||
      input.objective.toLowerCase().includes("synthes") ||
      input.title.toLowerCase().includes("synthes");

    const trigger = shouldTriggerGeminiSynthesis({
      contradictions: unresolvedContradictions,
      providerCount: contributingProviders.size,
      requestedSynthesis: Boolean(explicitSynthesis),
      apolloReturnedEmpty,
      wikipediaThin,
    });

    if (trigger.shouldTrigger) {
      pushEvent("Gemini Synthesis", trigger.reason, "agent");
      const prompt = buildGeminiSynthesisPrompt(context, findings, unresolvedContradictions, pool);
      const result = await callGeminiSynthesis({
        prompt,
        // Google Search tool: useful when evidence is stale or thin.
        useGoogleSearch: unresolvedContradictions.length === 0,
      });

      if (result) {
        // Persist the synthesis as a real Evidence row (BR-SW-03) and link it
        // to a knowledge_facts row whose confidence reflects Gemini's own score.
        const synthEvidenceId = await persistGeminiSynthesis(
          orgId,
          userId,
          companyId,
          investigationId,
          context,
          result,
        );
        if (synthEvidenceId) {
          // Link the same knowledge_fact to the underlying evidence rows that
          // the synthesis actually drew from (the traceable "Why?" chain).
          const sourceEvidenceIds = new Set<string>();
          for (const c of unresolvedContradictions) {
            const target = findings.find((f) => f.factId === c.factId);
            if (target) {
              for (const eid of target.evidenceIds) sourceEvidenceIds.add(eid);
            }
          }
          await linkFactEvidence(synthEvidenceId, [...sourceEvidenceIds]);

          // Log the provider call (provider_call_log). Gemini bills in tokens,
          // not credits — the creditCost column stores the total token count.
          await logProviderCall({
            orgId,
            investigationId,
            providerName: "gemini-synthesis",
            callType: "synthesis",
            creditCost: result.tokenUsage.totalTokens || null,
          });

          // Reflect the synthesis as an evidence view.
          evidenceViews.push({
            id: synthEvidenceId,
            title: "Gemini synthesis",
            snippet: result.summary.slice(0, 240),
            source: "gemini-synthesis",
            date: new Date().toLocaleDateString(),
            relevance: relevanceFrom(result.confidence ?? 65),
            url: null,
          });

          // Gemini's synthesis becomes the session summary.
          summary = result.summary;
        }
      }
    } else {
      console.log(`[gemini-synthesis] not triggered: ${trigger.reason}`);
    }
  } else {
    console.log("[gemini-synthesis] no GEMINI_API_KEY/GOOGLE_API_KEY configured; skipping synthesis");
  }

  // Per SRS §9.10, every fact must link ≥1 evidence: reflect evidence views.
  for (const f of findings) {
    for (const eid of f.evidenceIds) {
      const seed = pool.find((p) => p.id === eid);
      if (seed && !evidenceViews.some((e) => e.id === eid)) {
        evidenceViews.push({
          id: eid,
          title: seed.factLabel,
          snippet: seed.snippet,
          source: seed.sourceName,
          date: seed.sourceDate ? new Date(seed.sourceDate).toLocaleDateString() : new Date().toLocaleDateString(),
          relevance: relevanceFrom(seed.reliability),
          url: seed.sourceUrl,
        });
      }
    }
  }

  for (const f of findings) {
    const isApproved = f.confidence >= 80;
    facts.push({
      fact: f.title,
      category: f.tag,
      verified: isApproved,
      reviewState: isApproved ? "approved" : "discovered",
    });
  }

  emit(100);

  const state: ResearchSessionState = {
    agents,
    events,
    findings,
    evidence: evidenceViews,
    sources,
    facts,
    confidence: { overall, breakdown },
    contradictions,
    summary,
  };

  return { state, factIds: persistedFactIds };
}

/**
 * Contradiction detector (FR-RC-04, UC-01-F2) — look for an existing approved
 * fact of the SAME subject + category whose value materially conflicts with a
 * newly gathered candidate. Conflicting candidates are flagged for a reviewer
 * and given reduced confidence; they are NEVER silently over-written.
 */
async function findConflictingFact(
  orgId: string,
  subjectId: string,
  category: string,
  candidateValue: string,
): Promise<typeof knowledgeFacts.$inferSelect | null> {
  const sameCategoryApproved = await db
    .select()
    .from(knowledgeFacts)
    .where(
      and(
        eq(knowledgeFacts.orgId, orgId),
        eq(knowledgeFacts.subjectType, "company"),
        eq(knowledgeFacts.subjectId, subjectId),
        eq(knowledgeFacts.category, category),
        eq(knowledgeFacts.reviewState, "approved"),
        isNull(knowledgeFacts.archivedAt),
      ),
    )
    .limit(50);

  for (const existing of sameCategoryApproved) {
    if (valuesConflict(candidateValue, existing.value)) return existing;
  }
  return null;
}

/**
 * Cross-provider conflict detector — when two seeds from different providers
 * share the same factLabel + category but have materially different factValues,
 * flag the second one as a conflict. This prevents one provider's data from
 * silently overwriting the other; both are persisted but the conflict is
 * surfaced for human review (FR-ORC-02).
 *
 * @param persistedFindings The findings already accumulated in this session.
 * @param seed The new seed about to be persisted.
 * @returns The earlier seed it conflicts with, or null.
 */

export {
  valuesConflict,
  extractNumber,
  findCrossProviderConflict as _findCrossProviderConflict,
} from "./conflict-detector";
import {
  valuesConflict,
  findCrossProviderConflict,
} from "./conflict-detector";

/**
 * Persist a finding as an Evidence + KnowledgeFact pair (BR-SW-03).
 * Returns the created KnowledgeFact id (for the approve/reject flow).
 */
async function persistFinding(
  orgId: string,
  userId: string | null,
  companyId: string | null,
  investigationId: string,
  seed: EvidenceSeed,
  reason?: string,
): Promise<string> {
  const [ev] = await db
    .insert(evidence)
    .values({
      orgId,
      sourceType: seed.sourceType as never,
      providerName: seed.providerName ?? null,
      sourceUrl: seed.sourceUrl,
      sourceName: seed.sourceName,
      sourceDate: seed.sourceDate ? new Date(seed.sourceDate) : null,
      fetchedAt: seed.fetchedAt ? new Date(seed.fetchedAt) : null,
      content: seed.snippet,
      rawResponse: seed.rawResponse ?? null,
      reliabilityScore: seed.reliability / 100,
      verificationStatus: "pending",
      collectedBy: "research_agent",
      investigationId,
    })
    .returning();

  const [fact] = await db
    .insert(knowledgeFacts)
    .values({
      orgId,
      subjectType: "company",
      subjectId: companyId ?? investigationId,
      category: seed.category,
      label: seed.factLabel,
      value: seed.factValue,
      reviewState: "discovered",
      verificationStatus: "pending",
      confidenceScore: seed.reliability / 100,
      modifiedBy: userId,
      modificationReason: reason ?? `Research finding from investigation ${investigationId}`,
    })
    .returning();

  await db
    .insert(factEvidence)
    .values({ factId: fact.id, evidenceId: ev.id })
    .onConflictDoNothing();

  return fact.id;
}

/**
 * Persist a Gemini synthesis as an Evidence row and a KnowledgeFact row.
 * The Evidence carries providerName "gemini-synthesis", the raw Gemini
 * response (untouched), and a confidence score derived from Gemini's own
 * output when available, else a documented default of 0.65.
 *
 * Returns the new Evidence id, or null on failure (fail-silent).
 */
async function persistGeminiSynthesis(
  orgId: string,
  userId: string | null,
  companyId: string | null,
  investigationId: string,
  context: CompanyContext | null,
  result: { summary: string; confidence: number | null; rawResponse: unknown },
): Promise<string | null> {
  const DEFAULT_GEMINI_CONFIDENCE = 0.65;
  const confidence = result.confidence != null ? result.confidence / 100 : DEFAULT_GEMINI_CONFIDENCE;

  try {
    const [ev] = await db
      .insert(evidence)
      .values({
        orgId,
        sourceType: "ai_research",
        providerName: "gemini-synthesis",
        sourceName: "Gemini synthesis",
        sourceUrl: null,
        sourceDate: null,
        fetchedAt: new Date(),
        content: result.summary,
        contentHash: null,
        rawResponse: result.rawResponse,
        reliabilityScore: confidence,
        verificationStatus: "pending",
        collectedBy: "research_agent",
        investigationId,
      })
      .returning();

    const [fact] = await db
      .insert(knowledgeFacts)
      .values({
        orgId,
        subjectType: "company",
        subjectId: companyId ?? investigationId,
        category: "synthesis",
        label: "Gemini synthesis",
        value: result.summary,
        reviewState: "discovered",
        verificationStatus: "pending",
        confidenceScore: confidence,
        modifiedBy: userId,
        modificationReason: `gemini-synthesis for investigation ${investigationId}`,
      })
      .returning();

    await db
      .insert(factEvidence)
      .values({ factId: fact.id, evidenceId: ev.id })
      .onConflictDoNothing();

    return ev.id;
  } catch (err) {
    console.error("[gemini-synthesis] failed to persist synthesis evidence:", err);
    return null;
  }
}

/**
 * Link a knowledge_fact to the underlying evidence rows the synthesis drew from.
 * This is what makes the "Why?" explainability view traceable: the synthesis
 * fact's id points back to both the synthesis evidence and each source row.
 *
 * Source evidence ids come from provider-gathered findings, which may include
 * virtual ids (e.g. "web-wikipedia-<session>-1") that have no corresponding
 * row in the `evidence` table. Only ids that actually exist as evidence rows
 * can be linked — otherwise the insert violates the fact_evidence FK.
 */
async function linkFactEvidence(
  synthEvidenceId: string,
  sourceEvidenceIds: string[],
): Promise<void> {
  try {
    // The synthesis fact is the one we created in persistGeminiSynthesis with
    // category "synthesis". Find its id by looking up the evidence back-link.
    const links = await db
      .select({ factId: factEvidence.factId })
      .from(factEvidence)
      .where(eq(factEvidence.evidenceId, synthEvidenceId));
    const factId = links[0]?.factId;
    if (!factId) return;

    if (sourceEvidenceIds.length > 0) {
      const existing = await db
        .select({ id: evidence.id })
        .from(evidence)
        .where(and(inArray(evidence.id, sourceEvidenceIds), isNull(evidence.archivedAt)));

      // Link that same knowledge_fact to each real source evidence row.
      for (const row of existing) {
        await db
          .insert(factEvidence)
          .values({ factId, evidenceId: row.id })
          .onConflictDoNothing();
      }
    }
  } catch (err) {
    console.error("[gemini-synthesis] failed to link source evidence:", err);
  }
}

/**
 * Build the Gemini synthesis prompt from the session's context, findings,
 * unresolved contradictions, and evidence pool.
 */
function buildGeminiSynthesisPrompt(
  context: CompanyContext | null,
  findings: ResearchFinding[],
  unresolvedContradictions: ContradictionView[],
  pool: EvidenceSeed[],
): string {
  const name = context?.name ?? "the target company";
  const parts: string[] = [];
  parts.push(
    `You are Orion's Research Agent performing a SYNTHESIS step for "${name}".`,
    "",
    "GATHERED EVIDENCE:",
  );
  if (pool.length > 0) {
    parts.push(...pool.map((p) => `- [${p.category}] ${p.factLabel} = ${p.factValue} (${p.sourceName})`));
  } else {
    parts.push("- (no structured evidence gathered)");
  }
  if (findings.length > 0) {
    parts.push("", "FINDINGS:", ...findings.map((f) => `- ${f.title}: ${f.detail}`));
  }
  if (unresolvedContradictions.length > 0) {
    parts.push(
      "",
      "UNRESOLVED CONTRADICTIONS:",
      ...unresolvedContradictions.map(
        (c) => `- ${c.category}: "${c.candidateValue}" (candidate) vs "${c.existingValue}" (existing)`,
      ),
    );
  }
  parts.push(
    "",
    "Your task: PRODUCE A CONFLICT-RESOLVED SYNTHESIS. Reconcile the contradictory" +
      " evidence where possible. When the evidence is thin or stale, use Google" +
      " Search to find corroborating data. Clearly state which value you recommend" +
      " and why. If you state a confidence score, format it as 'confidence: N' where" +
      " N is 0-100. Do not fabricate sources.",
  );
  return parts.join("\n");
}

function buildFinding(
  seed: EvidenceSeed,
  thread: { agentName: string; tag: string; tagColor: string },
  index: number,
  investigationId: string,
  plan: ResearchPlan,
  conflicting?: unknown,
): ResearchFinding {
  const penalized = Boolean(conflicting);
  const confidence = computeConfidence(seed, penalized);
  return {
    id: `finding-${investigationId.slice(0, 8)}-${index}`,
    title: seed.factLabel,
    detail: `${seed.factValue} — sourced from ${seed.sourceName}. ${plan.label} synthesis.`,
    confidence,
    tag: thread.tag,
    tagColor: thread.tagColor,
    factId: null,
    evidenceIds: [seed.id],
    approved: false,
    rejected: false,
    contradiction: conflicting ? { title: "Conflicting evidence", detail: "Review before approval." } : null,
  };
}

function buildContextString(
  context: CompanyContext | null,
  pool: EvidenceSeed[],
  contactRows: typeof contacts.$inferSelect[],
): string {
  const parts: string[] = [];
  if (context) {
    parts.push(
      `COMPANY: ${context.name}`,
      `Industry: ${context.industry ?? "n/a"}`,
      `Employees: ${context.employeeCount ?? "n/a"}`,
      `Revenue: ${context.annualRevenue ?? "n/a"}`,
      `Tech stack: ${context.techStack.join(", ") || "n/a"}`,
      `Health score: ${context.healthScore ?? "n/a"}`,
    );
  }
  if (contactRows.length > 0) {
    parts.push(
      "KEY CONTACTS:",
      ...contactRows.map((c) => `- ${c.firstName} ${c.lastName} (${c.jobTitle})`),
    );
  }
  if (pool.length > 0) {
    parts.push("KNOWLEDGE REPOSITORY:", ...pool.map((p) => `- [${p.category}] ${p.factLabel} = ${p.factValue} (${p.sourceName})`));
  }
  parts.push("None of the above should be invented; ground every finding in real data when available.");
  return parts.join("\n");
}

function buildSummary(
  context: CompanyContext | null,
  findings: ResearchFinding[],
  contradictions: ContradictionView[],
): string {
  const name = context?.name ?? "the target company";
  const strengths = findings.filter((f) => f.confidence >= 85).length;
  const watches = contradictions.length;
  if (findings.length === 0) {
    return `No strong signals were surfaced for ${name} in this investigation. Consider widening the research scope or adding more source data to the Knowledge Repository.`;
  }
  return `${name} shows ${strengths} high-confidence signal(s) and ${watches} item(s) requiring review. ${contradictions.length > 0 ? "The Research Agent flagged conflicting evidence for a reviewer before committing new facts." : "Findings are well-evidenced and consistent."}`;
}

function contactAvailable(plan: ResearchPlan): boolean {
  return true;
}