import { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ChevronRight,
  Filter,
  RefreshCw,
  Download,
  Clock,
  Zap,
  Building2,
  TrendingUp,
  TrendingDown,
  Users,
  Briefcase,
  DollarSign,
  Newspaper,
  AlertTriangle,
  CheckCircle,
  ArrowUpRight,
  MoreHorizontal,
  Calendar,
  SlidersHorizontal,
  Star,
  Bookmark,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type EventKind =
  | "signal"
  | "news"
  | "earnings"
  | "hiring"
  | "product"
  | "exec"
  | "funding"
  | "competitive"
  | "contract";

type Priority = "critical" | "high" | "medium" | "low";

interface TimelineEvent {
  id: string;
  kind: EventKind;
  company: string;
  companyTag: string;
  title: string;
  body: string;
  source: string;
  time: string;
  priority: Priority;
  pinned?: boolean;
  starred?: boolean;
}

// ─── Config maps ─────────────────────────────────────────────────────────────

const KIND_CONFIG: Record<EventKind, { label: string; color: string; bg: string; border: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  signal:      { label: "Signal",      color: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A", icon: Zap },
  news:        { label: "News",        color: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", icon: Newspaper },
  earnings:    { label: "Earnings",    color: "#8B5CF6", bg: "#FAF5FF", border: "#DDD6FE", icon: TrendingUp },
  hiring:      { label: "Hiring",      color: "#22C55E", bg: "#F0FDF4", border: "#BBF7D0", icon: Briefcase },
  product:     { label: "Product",     color: "#0EA5E9", bg: "#F0F9FF", border: "#BAE6FD", icon: Star },
  exec:        { label: "Exec Change", color: "#EC4899", bg: "#FDF2F8", border: "#FBCFE8", icon: Users },
  funding:     { label: "Funding",     color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", icon: DollarSign },
  competitive: { label: "Competitive", color: "#EF4444", bg: "#FEF2F2", border: "#FECACA", icon: TrendingDown },
  contract:    { label: "Contract",    color: "#6366F1", bg: "#EEF2FF", border: "#C7D2FE", icon: CheckCircle },
};

const PRIORITY_CONFIG: Record<Priority, { label: string; color: string; bg: string }> = {
  critical: { label: "Critical", color: "#DC2626", bg: "#FEF2F2" },
  high:     { label: "High",     color: "#D97706", bg: "#FFFBEB" },
  medium:   { label: "Medium",   color: "#2563EB", bg: "#EFF6FF" },
  low:      { label: "Low",      color: "#6B7280", bg: "#F9FAFB" },
};

// ─── Event data ───────────────────────────────────────────────────────────────

const TODAY_EVENTS: TimelineEvent[] = [
  {
    id: "t1",
    kind: "competitive",
    company: "Stripe Engineering",
    companyTag: "STRIPE",
    title: "Databricks POC initiated by Stripe Engineering team",
    body: "LinkedIn signals indicate 14 engineers from Stripe's data platform team attended a Databricks-hosted workshop in San Francisco. 3 job postings now reference MLflow and Unity Catalog experience. Combined ARR at risk: $1.2M.",
    source: "LinkedIn Jobs API",
    time: "9:02 AM",
    priority: "critical",
    pinned: true,
  },
  {
    id: "t2",
    kind: "hiring",
    company: "Snowflake Inc.",
    companyTag: "SNOW",
    title: "Snowflake posts 47 new ML/AI engineering roles",
    body: "Job postings on LinkedIn and Greenhouse indicate a major headcount expansion in ML infrastructure. Roles reference Cortex AI, Iceberg, and Horizon — all Snowflake-native features. Strong indicator of platform lock-in deepening.",
    source: "LinkedIn Jobs API",
    time: "8:47 AM",
    priority: "high",
    starred: true,
  },
  {
    id: "t3",
    kind: "earnings",
    company: "Snowflake Inc.",
    companyTag: "SNOW",
    title: "Snowflake Q2 FY2025 earnings beat consensus by 8%",
    body: "Product revenue of $829M exceeded analyst estimates of $768M. RPO grew 48% YoY to $5.2B. CEO Sridhar Ramaswamy cited Cortex AI as a key growth driver, with 2,000+ customers now using AI features.",
    source: "SEC EDGAR",
    time: "8:15 AM",
    priority: "high",
  },
  {
    id: "t4",
    kind: "signal",
    company: "Cloudflare",
    companyTag: "NET",
    title: "New CDO hire signals data infrastructure re-evaluation",
    body: "Cloudflare appointed Maria Santos as Chief Data Officer effective September 1. Her prior role as VP Data at Confluent suggests a potential shift toward streaming-first architecture. 60–90 day window before platform decisions solidify.",
    source: "Crunchbase / LinkedIn",
    time: "7:30 AM",
    priority: "high",
  },
  {
    id: "t5",
    kind: "product",
    company: "Databricks",
    companyTag: "DBX",
    title: "Databricks announces Delta Lake 4.0 with native Iceberg support",
    body: "Delta Lake 4.0 bridges the gap between Databricks and Snowflake Iceberg open table format. This neutralises a key Snowflake differentiator in accounts currently evaluating both platforms.",
    source: "Databricks Blog",
    time: "6:55 AM",
    priority: "high",
  },
];

const YESTERDAY_EVENTS: TimelineEvent[] = [
  {
    id: "y1",
    kind: "funding",
    company: "Figma",
    companyTag: "FIGMA",
    title: "Figma raises $1B Series F at $12.5B valuation",
    body: "Figma closed a $1B Series F led by Andreessen Horowitz. Post-money valuation at $12.5B, up from $10B at Adobe acquisition attempt. Data infrastructure spend expected to scale proportionally — likely to accelerate Snowflake seat expansion.",
    source: "TechCrunch / Crunchbase",
    time: "Yesterday · 4:12 PM",
    priority: "medium",
  },
  {
    id: "y2",
    kind: "contract",
    company: "NVIDIA",
    companyTag: "NVDA",
    title: "NVIDIA–Snowflake partnership agreement expanded",
    body: "NVIDIA and Snowflake extended their joint go-to-market agreement for another 3 years. NVIDIA AI Enterprise will be distributed through Snowflake Marketplace, deepening integration across GPU-accelerated analytics.",
    source: "SEC 8-K Filing",
    time: "Yesterday · 2:48 PM",
    priority: "medium",
    starred: true,
  },
  {
    id: "y3",
    kind: "signal",
    company: "Salesforce",
    companyTag: "CRM",
    title: "Salesforce evaluating Snowflake as CRM Analytics backend",
    body: "G2 review mentions from Salesforce employees reference a Q4 initiative to replace internal Redshift clusters with Snowflake. Timeline aligns with Salesforce's fiscal year budget cycle starting Feb 2026.",
    source: "G2 Crowd · 847 reviews",
    time: "Yesterday · 11:22 AM",
    priority: "medium",
  },
  {
    id: "y4",
    kind: "exec",
    company: "AWS",
    companyTag: "AWS",
    title: "AWS Redshift GM departs for Databricks",
    body: "James Whitfield, GM of Amazon Redshift, announced departure effective October 15. He joins Databricks as VP of Enterprise Sales. Loss of key Redshift executive may create temporary vulnerability in AWS data platform positioning.",
    source: "LinkedIn",
    time: "Yesterday · 9:05 AM",
    priority: "low",
  },
];

const WEEK_EVENTS: TimelineEvent[] = [
  {
    id: "w1",
    kind: "competitive",
    company: "Cloudflare",
    companyTag: "NET",
    title: "Cloudflare VP Data registered for Databricks Summit 2025",
    body: "Public attendee list for Databricks Data + AI Summit shows Cloudflare's VP of Data Engineering registered. Combined with the CDO hire signal, this represents a 2nd-degree competitive risk event for Snowflake.",
    source: "Databricks Events",
    time: "Jul 30 · 3:41 PM",
    priority: "high",
  },
  {
    id: "w2",
    kind: "news",
    company: "Snowflake Inc.",
    companyTag: "SNOW",
    title: "Snowflake Cortex AI launch announced for GA",
    body: "Cortex AI enters general availability with support for LLM inference directly on Snowflake data. Native integration removes the need for external ML platforms for common workloads — directly challenging Databricks MLflow.",
    source: "Snowflake Blog",
    time: "Jul 29 · 10:00 AM",
    priority: "medium",
  },
  {
    id: "w3",
    kind: "hiring",
    company: "Figma",
    companyTag: "FIGMA",
    title: "Figma posts 12 data engineering roles mentioning Snowflake",
    body: "Recent Figma job postings explicitly list Snowflake expertise as required or preferred. JDs reference dbt, Fivetran, and Looker — the modern data stack Snowflake targets. Strong pull-through indicator.",
    source: "LinkedIn Jobs API",
    time: "Jul 28 · 2:15 PM",
    priority: "low",
  },
];

// ─── Stat strip ───────────────────────────────────────────────────────────────

const stats = [
  { label: "Events Today",    value: "23",   icon: Calendar,      color: "#3B82F6", bg: "#EFF6FF" },
  { label: "New Signals",     value: "8",    icon: Zap,           color: "#F59E0B", bg: "#FFFBEB" },
  { label: "Active Accounts", value: "47",   icon: Building2,     color: "#22C55E", bg: "#F0FDF4" },
  { label: "Critical",        value: "3",    icon: AlertTriangle, color: "#EF4444", bg: "#FEF2F2" },
  { label: "Sources Synced",  value: "12",   icon: RefreshCw,     color: "#8B5CF6", bg: "#FAF5FF" },
];

// ─── Right panel ─────────────────────────────────────────────────────────────

const topAccounts = [
  { name: "Snowflake Inc.", events: 9, risk: "low",      color: "#22C55E" },
  { name: "Stripe Engineering", events: 6, risk: "high",  color: "#EF4444" },
  { name: "Cloudflare",    events: 5, risk: "high",      color: "#EF4444" },
  { name: "Databricks",    events: 4, risk: "critical",  color: "#DC2626" },
  { name: "Figma",         events: 3, risk: "medium",    color: "#F59E0B" },
];

const trendingTopics = [
  { label: "Delta Lake",        count: 12, up: true },
  { label: "ML/AI Hiring",      count: 9,  up: true },
  { label: "Cortex AI",         count: 7,  up: true },
  { label: "Iceberg Format",    count: 6,  up: false },
  { label: "Budget Q4",         count: 5,  up: true },
  { label: "Data Platform POC", count: 4,  up: false },
];

// ─── Event card ───────────────────────────────────────────────────────────────

function EventCard({ event }: { event: TimelineEvent }) {
  const cfg = KIND_CONFIG[event.kind];
  const pri = PRIORITY_CONFIG[event.priority];
  const KindIcon = cfg.icon;
  return (
    <div className="relative flex gap-4 group">
      {/* timeline dot + line */}
      <div className="flex flex-col items-center shrink-0">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center z-10 shrink-0 border-2"
          style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}
        >
          <KindIcon size={15} style={{ color: cfg.color }} />
        </div>
        <div className="w-px flex-1 bg-[#E5E7EB] mt-1" style={{ minHeight: 12 }} />
      </div>

      {/* card body */}
      <div className="flex-1 pb-6 min-w-0">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden hover:shadow-[0px_4px_12px_rgba(0,0,0,0.06)] transition-shadow">
          {/* card header */}
          <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <span className="text-[12px] font-semibold text-[#111827]">{event.company}</span>
              <span className="text-[10px] font-mono text-[#9CA3AF]">{event.companyTag}</span>
              <span
                className="text-[10px] font-medium rounded-full px-2 py-0.5"
                style={{ color: cfg.color, backgroundColor: cfg.bg, border: `1px solid ${cfg.border}` }}
              >
                {cfg.label}
              </span>
              {event.priority !== "low" && (
                <span
                  className="text-[10px] font-medium rounded-full px-2 py-0.5"
                  style={{ color: pri.color, backgroundColor: pri.bg }}
                >
                  {pri.label}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {event.starred && <Star size={13} className="text-[#F59E0B] fill-[#F59E0B]" />}
              {event.pinned && <Bookmark size={13} className="text-[#3B82F6] fill-[#3B82F6]" />}
              <button className="opacity-0 group-hover:opacity-100 transition-opacity text-[#9CA3AF] hover:text-[#374151]">
                <MoreHorizontal size={14} />
              </button>
            </div>
          </div>

          <div className="px-4 pb-3.5">
            <p className="text-[13px] font-semibold text-[#111827] mb-1 leading-snug">{event.title}</p>
            <p className="text-[12px] text-[#596374] leading-relaxed mb-3">{event.body}</p>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF]">
                <Clock size={11} />
                <span>{event.time}</span>
                <span className="mx-1 text-[#E5E7EB]">·</span>
                <span className="truncate max-w-[160px]">{event.source}</span>
              </div>
              <button className="flex items-center gap-1 text-[11px] text-[#3B82F6] hover:text-[#1D4ED8] font-medium shrink-0">
                View evidence <ArrowUpRight size={11} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Date group header ────────────────────────────────────────────────────────

function DateGroup({ label, count, events }: { label: string; count: number; events: TimelineEvent[] }) {
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Calendar size={13} className="text-[#9CA3AF]" />
          <span className="text-[12px] font-semibold text-[#374151]">{label}</span>
          <span className="text-[11px] text-[#9CA3AF] font-medium bg-[#F3F4F6] rounded-full px-2 py-0.5">{count}</span>
        </div>
        <div className="flex-1 h-px bg-[#E5E7EB]" />
      </div>
      <div>
        {events.map((ev) => (
          <EventCard key={ev.id} event={ev} />
        ))}
      </div>
    </div>
  );
}

// ─── Filter pill ──────────────────────────────────────────────────────────────

function FilterPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`text-[12px] font-medium rounded-full px-3 py-1 border transition-colors whitespace-nowrap ${
        active
          ? "bg-[#111827] text-white border-[#111827]"
          : "bg-white text-[#596374] border-[#E5E7EB] hover:bg-[#F9FAFB]"
      }`}
    >
      {label}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

const ALL_KINDS: EventKind[] = ["signal", "news", "earnings", "hiring", "product", "exec", "funding", "competitive", "contract"];

export default function Timeline() {
  const [activeFilter, setActiveFilter] = useState<EventKind | "all">("all");

  function filterEvents(events: TimelineEvent[]) {
    if (activeFilter === "all") return events;
    return events.filter((e) => e.kind === activeFilter);
  }

  const todayFiltered = filterEvents(TODAY_EVENTS);
  const yesterdayFiltered = filterEvents(YESTERDAY_EVENTS);
  const weekFiltered = filterEvents(WEEK_EVENTS);

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="timeline" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Timeline</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">Account Activity Timeline</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  Account Activity Timeline
                  <span className="text-[12px] font-medium bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] rounded-full px-2.5 py-0.5">
                    Aug 2, 2026
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Chronological feed of signals, news, and events across all monitored accounts
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <RefreshCw size={12} /> Refresh
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <SlidersHorizontal size={12} /> Settings
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Download size={12} /> Export
                </button>
              </div>
            </div>

            {/* ── Stats strip ── */}
            <div className="grid grid-cols-5 gap-4">
              {stats.map(({ label, value, icon: Icon, color, bg }) => (
                <div key={label} className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] px-4 py-3.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
                    <Icon size={16} style={{ color }} />
                  </div>
                  <div>
                    <p className="text-[20px] font-semibold text-[#111827] leading-tight">{value}</p>
                    <p className="text-[11px] text-[#596374] font-medium mt-0.5">{label}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* ── 3-col body ── */}
            <div className="grid grid-cols-12 gap-5">

              {/* ── Left: filters ── */}
              <div className="col-span-3 space-y-4">

                {/* Date range */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Date Range</span>
                  </div>
                  <div className="p-3 space-y-1">
                    {["Today", "Last 7 days", "Last 30 days", "Last quarter", "Custom range"].map((d, i) => (
                      <button
                        key={d}
                        className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors ${
                          i === 0 ? "bg-[#111827] text-white font-medium" : "text-[#374151] hover:bg-[#F9FAFB]"
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Event types */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Event Types</span>
                    <button className="text-[11px] text-[#3B82F6]">All</button>
                  </div>
                  <div className="p-3 space-y-0.5">
                    {ALL_KINDS.map((k) => {
                      const cfg = KIND_CONFIG[k];
                      const KIcon = cfg.icon;
                      const count = [...TODAY_EVENTS, ...YESTERDAY_EVENTS, ...WEEK_EVENTS].filter((e) => e.kind === k).length;
                      return (
                        <button
                          key={k}
                          onClick={() => setActiveFilter(activeFilter === k ? "all" : k)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left ${
                            activeFilter === k ? "bg-[#F9FAFB] ring-1 ring-[#E5E7EB]" : "hover:bg-[#F9FAFB]"
                          }`}
                        >
                          <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0" style={{ backgroundColor: cfg.bg, border: `1px solid ${cfg.border}` }}>
                            <KIcon size={11} style={{ color: cfg.color }} />
                          </div>
                          <span className="text-[13px] text-[#374151] flex-1">{cfg.label}</span>
                          {count > 0 && (
                            <span className="text-[11px] text-[#9CA3AF] font-mono">{count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Priority filter */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Priority</span>
                  </div>
                  <div className="p-3 space-y-0.5">
                    {(["critical", "high", "medium", "low"] as Priority[]).map((p) => {
                      const cfg = PRIORITY_CONFIG[p];
                      return (
                        <div key={p} className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[#F9FAFB] cursor-pointer transition-colors">
                          <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cfg.color }} />
                          <span className="text-[13px] text-[#374151] flex-1 capitalize">{p}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ── Center: timeline feed ── */}
              <div className="col-span-6">
                {/* Filter pills */}
                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  <Filter size={13} className="text-[#9CA3AF] shrink-0" />
                  <FilterPill label="All" active={activeFilter === "all"} onClick={() => setActiveFilter("all")} />
                  {(["competitive", "signal", "earnings", "hiring"] as EventKind[]).map((k) => (
                    <FilterPill
                      key={k}
                      label={KIND_CONFIG[k].label}
                      active={activeFilter === k}
                      onClick={() => setActiveFilter(activeFilter === k ? "all" : k)}
                    />
                  ))}
                </div>

                {/* Today */}
                {todayFiltered.length > 0 && (
                  <DateGroup label="Today" count={todayFiltered.length} events={todayFiltered} />
                )}

                {/* Yesterday */}
                {yesterdayFiltered.length > 0 && (
                  <DateGroup label="Yesterday" count={yesterdayFiltered.length} events={yesterdayFiltered} />
                )}

                {/* This week */}
                {weekFiltered.length > 0 && (
                  <DateGroup label="Earlier this week" count={weekFiltered.length} events={weekFiltered} />
                )}

                {todayFiltered.length === 0 && yesterdayFiltered.length === 0 && weekFiltered.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <Clock size={32} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">No events match this filter</p>
                    <button onClick={() => setActiveFilter("all")} className="text-[13px] text-[#3B82F6] hover:underline">
                      Clear filter
                    </button>
                  </div>
                )}
              </div>

              {/* ── Right: activity summary ── */}
              <div className="col-span-3 space-y-4">

                {/* Activity heatmap / sparkline */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Activity — Last 7 days</span>
                  </div>
                  <div className="p-4">
                    {/* Bar chart */}
                    <div className="flex items-end gap-1.5 h-[56px] mb-2">
                      {[
                        { day: "W", val: 8 },
                        { day: "T", val: 5 },
                        { day: "F", val: 12 },
                        { day: "S", val: 3 },
                        { day: "S", val: 2 },
                        { day: "M", val: 14 },
                        { day: "T", val: 23 },
                      ].map(({ day, val }, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1">
                          <div
                            className="w-full rounded-sm"
                            style={{
                              height: `${(val / 23) * 100}%`,
                              backgroundColor: i === 6 ? "#111827" : "#E5E7EB",
                              minHeight: 3,
                            }}
                          />
                          <span className="text-[9px] text-[#9CA3AF] font-medium">{day}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#9CA3AF]">23 events today · <span className="text-[#16A34A] font-medium">↑ 64% vs last week</span></p>
                  </div>
                </div>

                {/* Top accounts */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Top Accounts</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {topAccounts.map(({ name, events, risk, color }) => (
                      <div key={name} className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-[#FAFAFA] transition-colors cursor-pointer">
                        <div className="w-6 h-6 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center shrink-0">
                          <Building2 size={11} className="text-[#9CA3AF]" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-medium text-[#111827] truncate">{name}</p>
                          <p className="text-[10px] text-[#9CA3AF]">{events} events</p>
                        </div>
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Trending topics */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Trending Topics</span>
                  </div>
                  <div className="p-3 space-y-1.5">
                    {trendingTopics.map(({ label, count, up }, i) => (
                      <div key={label} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-[#F9FAFB] cursor-pointer transition-colors">
                        <span className="text-[11px] text-[#9CA3AF] font-mono w-4 shrink-0">{i + 1}</span>
                        <span className="text-[13px] text-[#374151] flex-1">{label}</span>
                        <span className="text-[11px] font-medium text-[#9CA3AF]">{count}</span>
                        {up
                          ? <TrendingUp size={11} className="text-[#16A34A] shrink-0" />
                          : <TrendingDown size={11} className="text-[#EF4444] shrink-0" />}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Starred events */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Starred Events</span>
                  </div>
                  <div className="p-3 space-y-2">
                    {[...TODAY_EVENTS, ...YESTERDAY_EVENTS].filter((e) => e.starred).map((e) => {
                      const cfg = KIND_CONFIG[e.kind];
                      const KIcon = cfg.icon;
                      return (
                        <div key={e.id} className="bg-[#F9FAFB] rounded-lg p-2.5 cursor-pointer hover:bg-[#F3F4F6] transition-colors">
                          <div className="flex items-center gap-2 mb-1">
                            <div className="w-5 h-5 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: cfg.bg }}>
                              <KIcon size={10} style={{ color: cfg.color }} />
                            </div>
                            <span className="text-[11px] font-medium text-[#374151] truncate flex-1">{e.company}</span>
                            <Star size={10} className="text-[#F59E0B] fill-[#F59E0B] shrink-0" />
                          </div>
                          <p className="text-[11px] text-[#596374] leading-snug line-clamp-2">{e.title}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>

            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
