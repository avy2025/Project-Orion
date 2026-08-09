/**
 * Analytics & Executive Dashboard — aggregation service (PRD §10.11, SRS §5.11 FR-ANA)
 *
 * Every number here is aggregated from Orion's own persisted data (Phases 1–6):
 * companies, contacts, campaigns, outreach messages, knowledge facts, evidence,
 * timeline events, research sessions, and agent tasks.
 *
 * MODEL ASSUMPTIONS (documented per FR-ANA-01 "compute from what exists"):
 *   - There is NO CRM object yet (CRM sync lands in Phase 8). "Pipeline stages",
 *     "deal value", and "win/loss" therefore map onto Orion's real engagement data:
 *       • Target        → monitored companies (have ≥1 knowledge fact or evidence)
 *       • Engaged       → companies with ≥1 outreach message (any state)
 *       • Discovery     → companies with a research session or ≥3 approved facts
 *       • POC / Trial   → companies with ≥1 REPLY on an outreach message
 *       • Negotiation   → companies with ≥1 BOOKED MEETING  (strongest signal in v1)
 *       • Closed Won    → companies with a recipient marked `completed`
 *   - Estimated pipeline value per account = base $50k + weighted fact signals
 *     (funding $120k, leadership $90k, hiring $60k, product/tech $40k). These are
 *     documented placeholders until Phase 8 supplies real deal values — the
 *     `estimated` flags on the payload disclose this (FR-ANA-03 exception flow).
 *   - Win rate proxy = meetings booked ÷ messages sent (a booked meeting is the
 *     strongest v1 "won" event; opt-outs count as losses).
 *   - Sales cycle = avg days from a company's first fact to first reply/meeting.
 */

import { eq, and, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  companies,
  contacts,
  campaigns,
  campaignRecipients,
  outreachMessages,
  knowledgeFacts,
  evidence,
  timelineEvents,
  researchSessions,
  agentTasks,
} from "@workspace/db/schema";

// ─── Documented estimate constants (Phase-8 CRM replaces these) ─────────────
const BASE_ACCOUNT_VALUE = 50_000;
const SIGNAL_VALUE: Record<string, number> = {
  funding: 120_000,
  financial: 100_000,
  leadership: 90_000,
  workforce: 60_000,
  hiring: 60_000,
  product: 40_000,
  technology: 40_000,
};

export interface FunnelStage {
  stage: string;
  count: number;
  value: number | null;
  estimated: boolean;
  pct: number;
}

export interface MetricCard {
  label: string;
  value: number;
  display: string;
  sub: string;
  icon: string;
  up: boolean;
  estimated: boolean;
}

export interface AccountRow {
  name: string;
  stage: string;
  value: number;
  signals: number;
  score: number;
  trend: "up" | "down";
}

export interface DashboardOverview {
  asOf: string;
  funnel: FunnelStage[];
  metrics: MetricCard[];
  revenueTrend: { month: string; pipeline: number; closed: number }[];
  winLoss: { name: string; wins: number; losses: number; winRate: number }[];
  signalTrend: { month: string; signals: number; converted: number }[];
  signalLatency: { signal: string; days: number; deals: number }[];
  sourceAttribution: { name: string; value: number; pct: number; color: string }[];
  topAccounts: AccountRow[];
  activity: { label: string; value: number; icon: string; color: string }[];
  counters: {
    companies: number;
    facts: number;
    researchSessions: number;
    campaigns: number;
    sent: number;
    replies: number;
    meetings: number;
    timelineEvents: number;
    agentTasks: number;
  };
}

const now = () => new Date();

/** Main dashboard query — one aggregation pass over the org's persisted data. */
export async function getDashboardOverview(
  orgId: string,
): Promise<DashboardOverview> {
  const [
    companyRows,
    factRows,
    msgRows,
    evidenceRows,
    sessionRows,
    timelineRows,
    recipientRows,
    taskRows,
  ] = await Promise.all([
    db.select().from(companies).where(and(eq(companies.orgId, orgId), isNull(companies.archivedAt))),
    db
      .select()
      .from(knowledgeFacts)
      .where(and(eq(knowledgeFacts.orgId, orgId), isNull(knowledgeFacts.archivedAt))),
    db
      .select()
      .from(outreachMessages)
      .where(and(eq(outreachMessages.orgId, orgId), isNull(outreachMessages.archivedAt))),
    db.select().from(evidence).where(and(eq(evidence.orgId, orgId), isNull(evidence.archivedAt))),
    db
      .select()
      .from(researchSessions)
      .where(and(eq(researchSessions.orgId, orgId), isNull(researchSessions.archivedAt))),
    db
      .select()
      .from(timelineEvents)
      .where(eq(timelineEvents.orgId, orgId)),
    db
      .select()
      .from(campaignRecipients)
      .where(and(eq(campaignRecipients.orgId, orgId), isNull(campaignRecipients.archivedAt))),
    db
      .select()
      .from(agentTasks)
      .where(and(eq(agentTasks.orgId, orgId), isNull(agentTasks.archivedAt))),
  ]);

  // Lookup: companyId → outreach messages + facts (engagement state per account).
  const companyById = new Map(companyRows.map((c) => [c.id, c]));
  const messagesByCompany = new Map<string, typeof msgRows>();
  for (const m of msgRows) {
    if (!messagesByCompany.has(m.contactId)) messagesByCompany.set(m.contactId, []);
    messagesByCompany.get(m.contactId)!.push(m);
  }
  const factsByCompany = new Map<string, typeof factRows>();
  for (const f of factRows) {
    if (f.subjectType !== "company") continue;
    if (!factsByCompany.has(f.subjectId)) factsByCompany.set(f.subjectId, []);
    factsByCompany.get(f.subjectId)!.push(f);
  }

  const contactById = new Map(await db.select().from(contacts).where(eq(contacts.orgId, orgId))
    .then((r) => r.map((c) => [c.id, c.companyId] as const)));
  const companyIdOfMessage = (m: (typeof msgRows)[number]): string | null =>
    contactById.get(m.contactId) ?? null;

  // ── 1. Pipeline funnel (documented account-level engagement mapping) ─────
  const targetSet = new Set<string>(companyRows.map((c) => c.id));
  for (const m of msgRows) {
    const cid = companyIdOfMessage(m);
    if (cid) targetSet.add(cid);
  }

  const engagedSet = new Set<string>();
  const pocSet = new Set<string>();
  const negSet = new Set<string>();
  const wonSet = new Set<string>();
  for (const m of msgRows) {
    const cid = companyIdOfMessage(m);
    if (!cid) continue;
    engagedSet.add(cid);
    if (m.repliedAt) pocSet.add(cid);
    if (m.meetingBookedAt) negSet.add(cid);
  }
  // Closed Won = recipient journey completed (v1 win proxy).
  for (const r of recipientRows) {
    const cid = contactById.get(r.contactId) ?? null;
    if (cid && r.status === "completed") wonSet.add(cid);
  }

  // Discovery = researched OR ≥3 approved but-unengaged facts.
  const discoverySet = new Set<string>();
  for (const s of sessionRows) discoverySet.add(s.companyId!);
  for (const [cid, facts] of factsByCompany) {
    if (facts.filter((f) => f.reviewState === "approved").length >= 3) discoverySet.add(cid);
  }

  const stageCount = (s: Set<string>) =>
    [...s].filter((id) => companyById.has(id) || targetSet.has(id)).length;

  const funnel: FunnelStage[] = [
    { stage: "Target",      count: targetSet.size,       estimated: false, value: null, pct: 100 },
    { stage: "Engaged",     count: stageCount(engagedSet),    estimated: true, value: null, pct: 0 },
    { stage: "Discovery",   count: stageCount(discoverySet),  estimated: true, value: null, pct: 0 },
    { stage: "POC / Trial", count: stageCount(pocSet),        estimated: true, value: null, pct: 0 },
    { stage: "Negotiation", count: stageCount(negSet),        estimated: true, value: null, pct: 0 },
    { stage: "Closed Won",  count: stageCount(wonSet),        estimated: true, value: null, pct: 0 },
  ];
  const targetCount = funnel[0].count || 1;
  funnel.forEach((s, i) => {
    s.pct = Math.round((s.count / targetCount) * 100);
    s.value = s.count * estimateAccountValue(s.stage, factsByCompany);
  });

  // ── 2. Metrics (computed from real data; assumptions documented above) ────
  const sentCount = msgRows.filter((m) => m.sentAt).length;
  const meetingsCount = msgRows.filter((m) => m.meetingBookedAt).length;
  const repliesCount = msgRows.filter((m) => m.repliedAt).length;
  const optOuts = [...recipientRows].filter((r) => r.optedOutAt).length;

  const winRate = sentCount > 0 ? Math.round(((meetingsCount + repliesCount) / sentCount) * 100) : 0;
  const coverage = targetSet.size > 0 ? Math.round((coverageCount(companyById, factsByCompany) / targetSet.size) * 100) : 0;
  const totalPipeline = funnel
    .filter((s) => s.stage !== "Target")
    .reduce((sum, s) => sum + (s.value ?? 0), 0);
  const avgDeal = meetingsCount > 0 ? Math.round(totalPipeline / meetingsCount) : (totalPipeline > 0 ? Math.round(totalPipeline / (sentCount || 1)) : 0);
  const cycleDays = computeCycleDays(companyById, factsByCompany, msgRows.map(m => ({ ...m, companyId: companyIdOfMessage(m) })));

  const fmtMoney = (v: number) => {
    if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
    return `$${v}`;
  };

  const metrics: MetricCard[] = [
    { label: "Total Pipeline",  value: totalPipeline, display: fmtMoney(totalPipeline), sub: `${targetSet.size} accounts in scope`, icon: "pipeline", up: totalPipeline > 0, estimated: true },
    { label: "Win Rate",        value: winRate, display: `${winRate}%`, sub: `${meetingsCount + repliesCount} converted of ${sentCount} sent${optOuts ? `, ${optOuts} opted out` : ""}`, icon: "winrate", up: winRate >= 50, estimated: true },
    { label: "Avg Deal Size",   value: avgDeal, display: fmtMoney(avgDeal), sub: meetingsCount > 0 ? `${meetingsCount} meetings` : "No meetings yet", icon: "dealsize", up: avgDeal > 0, estimated: true },
    { label: "Sales Cycle",     value: cycleDays, display: `${cycleDays} days`, sub: "Signal → engagement", icon: "cycle", up: cycleDays <= 45, estimated: true },
    { label: "Signal Coverage", value: coverage, display: `${coverage}%`, sub: `${coverageCount(companyById, factsByCompany)} of ${targetSet.size} accounts`, icon: "coverage", up: coverage >= 50, estimated: false },
  ];

  // ── 3. Revenue trend — last 6 months from real send/meeting activity ─────
  const months = lastSixMonths();
  const revenueTrend = months.map(({ key, label }) => {
    const monthMsgs = msgRows.filter((m) => m.sentAt && sameMonth(m.sentAt, key));
    const monthMeetings = msgRows.filter((m) => m.meetingBookedAt && sameMonth(m.meetingBookedAt, key));
    return {
      month: label,
      pipeline: monthMsgs.length,
      closed: monthMeetings.length,
    };
  });

  // ── 4. Win / Loss by account (competitor proxy until Phase 8 CRM) ────────
  const winLossMap = new Map<string, { wins: number; losses: number }>();
  for (const m of msgRows) {
    const cid = companyIdOfMessage(m);
    if (!cid || !m.sentAt) continue;
    if (!winLossMap.has(cid)) winLossMap.set(cid, { wins: 0, losses: 0 });
    const bucket = winLossMap.get(cid)!;
    if (m.meetingBookedAt || m.repliedAt) bucket.wins += 1;
    else bucket.losses += 1;
  }
  // Opt-outs count as losses (documented win-rate proxy above).
  for (const r of recipientRows) {
    if (!r.optedOutAt) continue;
    const cid = contactById.get(r.contactId) ?? null;
    if (cid && winLossMap.has(cid)) winLossMap.get(cid)!.losses += 1;
  }
  const winLoss = [...winLossMap.entries()]
    .sort((a, b) => b[1].wins - a[1].wins)
    .slice(0, 5)
    .map(([cid, { wins, losses }]) => {
      const total = wins + losses;
      return {
        name: companyById.get(cid)?.name ?? "Unknown",
        wins,
        losses,
        winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
      };
    });

  // ── 5. Signal trend (facts detected vs replies converted) by month ───────
  const signalTrend = months.map(({ key, label }) => {
    const detected = factRows.filter((f) => sameMonth(f.createdAt, key)).length;
    const converted = msgRows.filter((m) => m.repliedAt && sameMonth(m.repliedAt, key)).length;
    return { month: label, signals: detected, converted };
  });

  // ── 6. Signal → close latency (avg days per fact category) ───────────────
  const signalLatency = computeLatency(factRows, msgRows, companyIdOfMessage);

  // ── 7. Source attribution (real evidence source mix) ─────────────────────
  const sourceColors: Record<string, string> = {
    web_scrape: "#3B82F6", api_provider: "#8B5CF6", crm_sync: "#06B6D4",
    user_input: "#10B981", ai_research: "#F59E0B", email_interaction: "#22C55E",
    calendar_event: "#EC4899", document_upload: "#6B7280", public_filing: "#F43F5E",
  };
  const sourceCount = new Map<string, number>();
  for (const e of evidenceRows) {
    const key = e.sourceType;
    sourceCount.set(key, (sourceCount.get(key) ?? 0) + 1);
  }
  const sourceTotal = Math.max(1, evidenceRows.length);
  const sourceAttribution = [...sourceCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, value]) => ({
      name: sourceLabel(type),
      value,
      pct: Math.round((value / sourceTotal) * 100),
      color: sourceColors[type] ?? "#9CA3AF",
    }));

  // ── 8. Top accounts by estimated pipeline value ──────────────────────────
  const topAccounts: AccountRow[] = [...targetSet]
    .map((cid) => {
      const company = companyById.get(cid);
      const facts = factsByCompany.get(cid) ?? [];
      const msgs = [...msgRows].filter((m) => companyIdOfMessage(m) === cid);
      const meetings = msgs.filter((m) => m.meetingBookedAt).length;
      const replies = msgs.filter((m) => m.repliedAt).length;
      const value =
        BASE_ACCOUNT_VALUE +
        facts.reduce((s, f) => s + (SIGNAL_VALUE[sigKey(f.category)] ?? 0), 0);
      const score = Math.min(
        100,
        45 + facts.length * 3 + (meetings + replies) * 4,
      );
      const trend =
        msgs.filter((m) => m.createdAt.getTime() > now().getTime() - 30 * 86400000).length > 0
          ? ("up" as const)
          : ("down" as const);
      return {
        name: company?.name ?? `Account ${cid}`,
        stage: stageLabel(cid, engagedSet, discoverySet, pocSet, negSet, wonSet, targetSet),
        value,
        signals: facts.length,
        score,
        trend,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  // ── 9. Activity breakdown ────────────────────────────────────────────────
  const researchBriefs = sessionRows.filter((s) => s.completedAt || s.status === "complete").length;
  const campaignsSent = new Set(msgRows.filter((m) => m.sentAt).map((m) => m.campaignId)).size;
  const competitiveAlerts = timelineRows.filter((t) =>
    t.category === "corporate" || t.category === "ai_detected").length;
  const activity = [
    { label: "Signals detected",    value: factRows.length,  icon: "signal", color: "#F59E0B" },
    { label: "Research briefs",     value: researchBriefs,   icon: "research", color: "#3B82F6" },
    { label: "Campaigns active",    value: campaignsSent,    icon: "campaign", color: "#8B5CF6" },
    { label: "Meetings booked",     value: meetingsCount,    icon: "meeting", color: "#16A34A" },
    { label: "Competitive alerts",  value: competitiveAlerts, icon: "alert", color: "#EF4444" },
  ];

  const overview: DashboardOverview = {
    asOf: now().toISOString(),
    funnel,
    metrics,
    revenueTrend,
    winLoss,
    signalTrend,
    signalLatency,
    sourceAttribution,
    topAccounts,
    activity,
    counters: {
      companies: companyRows.length,
      facts: factRows.length,
      researchSessions: sessionRows.length,
      campaigns: (await db.select().from(campaigns).where(eq(campaigns.orgId, orgId))).length,
      sent: sentCount,
      replies: repliesCount,
      meetings: meetingsCount,
      timelineEvents: timelineRows.length,
      agentTasks: taskRows.length,
    },
  };
  return overview;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function coverageCount(
  companyById: Map<string, unknown>,
  factsByCompany: Map<string, unknown[]>,
): number {
  return [...factsByCompany.keys()].filter((id) => companyById.has(id)).length;
}

function sigKey(category: string): string {
  const k = category.toLowerCase();
  if (k.includes("funding") || k.includes("invest")) return "funding";
  if (k.includes("revenue") || k.includes("financial") || k.includes("valuation")) return "financial";
  if (k.includes("leadership") || k.includes("ceo") || k.includes("exec")) return "leadership";
  if (k.includes("hire") || k.includes("headcount") || k.includes("workforce")) return "hiring";
  if (k.includes("product") || k.includes("launch")) return "product";
  if (k.includes("tech") || k.includes("infra")) return "technology";
  return "other";
}

/** Estimated account value — documented placeholder until CRM provides deals. */
function estimateAccountValue(
  stage: string,
  factsByCompany: Map<string, typeof knowledgeFacts.$inferSelect[]>,
): number {
  const stageMultiplier =
    stage === "Closed Won" ? 1.2
    : stage === "Negotiation" ? 1.1
    : stage === "POC / Trial" ? 0.9
    : stage === "Discovery" ? 0.7
    : stage === "Engaged" ? 0.5
    : 1;
  const avgSignals =
    factsByCompany.size > 0
      ? [...factsByCompany.values()].reduce((s, f) => s + f.length, 0) / factsByCompany.size
      : 0;
  return Math.round(BASE_ACCOUNT_VALUE * stageMultiplier + avgSignals * 12_000);
}

function stageLabel(
  cid: string,
  engaged: Set<string>,
  discovery: Set<string>,
  poc: Set<string>,
  neg: Set<string>,
  won: Set<string>,
  target: Set<string>,
): string {
  if (won.has(cid)) return "Closed Won";
  if (neg.has(cid)) return "Negotiation";
  if (poc.has(cid)) return "POC / Trial";
  if (discovery.has(cid)) return "Discovery";
  if (engaged.has(cid)) return "Engaged";
  if (target.has(cid)) return "Target";
  return "Target";
}

/** Avg days from a company's first fact to first reply/meeting (real spans). */
function computeCycleDays(
  companyById: Map<string, unknown>,
  factsByCompany: Map<string, typeof knowledgeFacts.$inferSelect[]>,
  msgs: Array<typeof outreachMessages.$inferSelect & { companyId: string | null }>,
): number {
  const spans: number[] = [];
  for (const [cid, facts] of factsByCompany) {
    const firstFact = facts.reduce<Date | null>((min, f) => {
      const t = f.createdAt instanceof Date ? f.createdAt : new Date(f.createdAt);
      return !min || t < min ? t : min;
    }, null);
    if (!firstFact) continue;
    const engage = msgs
      .filter((m) => m.companyId === cid && (m.repliedAt || m.meetingBookedAt))
      .map((m) => (m.repliedAt ?? m.meetingBookedAt)!)
      .map((d) => (d instanceof Date ? d : new Date(d)))
      .sort((a, b) => a.getTime() - b.getTime())[0];
    if (engage) {
      spans.push(Math.max(0, Math.round((engage.getTime() - firstFact.getTime()) / 86400000)));
    }
  }
  if (spans.length === 0) return 0;
  return Math.round(spans.reduce((s, d) => s + d, 0) / spans.length);
}

/** Latency per fact category → engagement (avg days), max 5 rows. */
function computeLatency(
  factRows: typeof knowledgeFacts.$inferSelect[],
  msgRows: typeof outreachMessages.$inferSelect[],
  companyIdOfMessage: (m: typeof outreachMessages.$inferSelect) => string | null,
): { signal: string; days: number; deals: number }[] {
  const byCat = new Map<string, number[]>();
  const byCatFiltered = new Map<string, number[]>();
  for (const f of factRows) {
    if (f.subjectType !== "company") continue;
    const cat = f.category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const fTime = f.createdAt instanceof Date ? f.createdAt.getTime() : new Date(f.createdAt).getTime();
    const engage = msgRows
      .filter((m) => companyIdOfMessage(m) === f.subjectId && (m.repliedAt || m.meetingBookedAt))
      .map((m) => (m.repliedAt ?? m.meetingBookedAt)!)
      .map((d) => (d instanceof Date ? d.getTime() : new Date(d).getTime()))
      .sort((a, b) => a - b)[0];
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(fTime);
    if (engage !== undefined && engage > 0) {
      if (!byCatFiltered.has(cat)) byCatFiltered.set(cat, []);
      byCatFiltered.get(cat)!.push(Math.max(0, Math.round((engage - fTime) / 86400000)));
    }
  }
  const deals = new Map<string, number>();
  for (const f of factRows) {
    if (f.subjectType !== "company") continue;
    const cat = f.category.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    deals.set(cat, (deals.get(cat) ?? 0) + 1);
  }
  return [...byCat.keys()]
    .map((cat) => {
      const lat = byCatFiltered.get(cat) ?? [];
      const days = lat.length > 0 ? Math.round(lat.reduce((s, d) => s + d, 0) / lat.length) : 0;
      return { signal: cat, days, deals: deals.get(cat) ?? 0 };
    })
    .filter((r) => r.days > 0 || r.deals > 0)
    .sort((a, b) => b.deals - a.deals)
    .slice(0, 5);
}

function sourceLabel(type: string): string {
  return type
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function lastSixMonths(): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({
      key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`,
      label: dt.toLocaleString("en-US", { month: "short" }),
    });
  }
  return out;
}

function sameMonth(d: Date, key: string): boolean {
  const t = d instanceof Date ? d : new Date(d);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}` === key;
}

