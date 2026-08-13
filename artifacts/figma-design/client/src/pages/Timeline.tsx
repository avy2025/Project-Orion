import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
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
  type LucideIcon,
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

interface ApiTimelineEvent {
  id: string;
  orgId: string;
  subjectType: string;
  subjectId: string;
  category: string;
  title: string;
  description: string | null;
  eventDate: string;
  confidenceScore: number | null;
  verificationStatus: string;
  discoveredBy: string | null;
}

interface ApiCompany {
  id: string;
  name: string;
  domain?: string | null;
}

interface TimelineItem {
  id: string;
  kind: EventKind;
  company: string;
  companyTag: string;
  title: string;
  body: string;
  source: string;
  time: string;
  priority: Priority;
  date: Date;
}

// ─── Config maps ─────────────────────────────────────────────────────────────

const KIND_CONFIG: Record<EventKind, { label: string; color: string; bg: string; border: string; icon: LucideIcon }> = {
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

/** Map a governed timeline category to a UI event kind (FR-OT-01). */
function kindForCategory(category: string): EventKind {
  const c = category.toLowerCase();
  switch (c) {
    case "financial": return "earnings";
    case "leadership": return "exec";
    case "workforce": return "hiring";
    case "product": return "product";
    case "technology": return "signal";
    case "sales_engagement": return "contract";
    case "corporate": return "news";
    default: return "signal";
  }
}

function priorityFor(conf: number | null, verification: string): Priority {
  if (verification === "verified" && conf != null && conf >= 0.92) return "critical";
  if (conf != null && conf >= 0.85) return "high";
  if (conf != null && conf >= 0.7) return "medium";
  return "low";
}

function tagFor(domain?: string | null): string {
  if (!domain) return "ORG";
  return domain.split(".")[0].toUpperCase().slice(0, 8);
}

// ─── Stat strip ───────────────────────────────────────────────────────────────

// ─── Main component ───────────────────────────────────────────────────────────

const ALL_KINDS: EventKind[] = ["signal", "news", "earnings", "hiring", "product", "exec", "funding", "competitive", "contract"];

export default function Timeline() {
  const [activeFilter, setActiveFilter] = useState<EventKind | "all">("all");

  const eventsQuery = useQuery<{ data: ApiTimelineEvent[]; pagination: { total: number } }>({
    queryKey: ["/api/timeline/events"],
  });
  const companiesQuery = useQuery<{ data: ApiCompany[] }>({
    queryKey: ["/api/companies"],
  });

  const companyById = useMemo(() => {
    const m = new Map<string, ApiCompany>();
    (companiesQuery.data?.data ?? []).forEach((c) => m.set(c.id, c));
    return m;
  }, [companiesQuery.data]);

  const items: TimelineItem[] = useMemo(() => {
    return (eventsQuery.data?.data ?? []).map((e) => {
      const company = companyById.get(e.subjectId);
      return {
        id: e.id,
        kind: kindForCategory(e.category),
        company: company?.name ?? "Related entity",
        companyTag: tagFor(company?.domain),
        title: e.title,
        body: e.description ?? "",
        source: e.discoveredBy ?? "timeline",
        time: formatDate(e.eventDate),
        priority: priorityFor(e.confidenceScore, e.verificationStatus),
        date: new Date(e.eventDate),
      };
    });
  }, [eventsQuery.data, companyById]);

  // Group into date buckets.
  const groups = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now); startOfDay.setHours(0, 0, 0, 0);
    const yesterday = new Date(startOfDay); yesterday.setDate(yesterday.getDate() - 1);
    const weekAgo = new Date(startOfDay); weekAgo.setDate(weekAgo.getDate() - 7);

    const today: TimelineItem[] = [];
    const yesterdayList: TimelineItem[] = [];
    const week: TimelineItem[] = [];
    const older: TimelineItem[] = [];

    items.forEach((it) => {
      const d = new Date(it.date);
      if (d >= startOfDay) today.push(it);
      else if (d >= yesterday) yesterdayList.push(it);
      else if (d >= weekAgo) week.push(it);
      else older.push(it);
    });

    return [
      { label: "Today", events: today },
      { label: "Yesterday", events: yesterdayList },
      { label: "Earlier this week", events: week },
      { label: "Older", events: older },
    ];
  }, [items]);

  const allCounts = useMemo(() => {
    const m = new Map<EventKind, number>();
    items.forEach((e) => m.set(e.kind, (m.get(e.kind) ?? 0) + 1));
    return m;
  }, [items]);

  const todayCount = groups[0].events.length;
  const criticalCount = items.filter((e) => e.priority === "critical").length;
  const stats = [
    { label: "Events",       value: String(eventsQuery.data?.pagination?.total ?? items.length), icon: Calendar,      color: "#3B82F6", bg: "#EFF6FF" },
    { label: "Today",        value: String(todayCount),          icon: Zap,           color: "#F59E0B", bg: "#FFFBEB" },
    { label: "Companies",     value: String(companyById.size),   icon: Building2,     color: "#22C55E", bg: "#F0FDF4" },
    { label: "Critical",     value: String(criticalCount), icon: AlertTriangle, color: "#EF4444", bg: "#FEF2F2" },
    { label: "Sources",      value: String(new Set(items.map((e) => e.source)).size), icon: RefreshCw, color: "#8B5CF6", bg: "#FAF5FF" },
  ];

  // Top accounts by event count.
  const topAccounts = useMemo(() => {
    const m = new Map<string, { name: string; events: number }>();
    items.forEach((e) => {
      const cur = m.get(e.company) ?? { name: e.company, events: 0 };
      cur.events += 1;
      m.set(e.company, cur);
    });
    return Array.from(m.values())
      .sort((a, b) => b.events - a.events)
      .slice(0, 5)
      .map((a, i) => ({ ...a, risk: (i < 2 ? "high" : "medium") as "high" | "medium", color: i < 2 ? "#EF4444" : "#F59E0B" }));
  }, [items]);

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
                    {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Chronological feed of signals, events, and observations across monitored accounts
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                  onClick={() => eventsQuery.refetch()}
                >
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

                {/* Event types */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Event Types</span>
                    <button className="text-[11px] text-[#3B82F6]" onClick={() => setActiveFilter("all")}>All</button>
                  </div>
                  <div className="p-3 space-y-0.5">
                    {ALL_KINDS.map((k) => {
                      const cfg = KIND_CONFIG[k];
                      const KIcon = cfg.icon;
                      const count = allCounts.get(k) ?? 0;
                      return (
                        <button
                          key={k}
                          onClick={() => setActiveFilter(activeFilter === k ? "all" : k)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors text-left ${activeFilter === k ? "bg-[#F9FAFB] ring-1 ring-[#E5E7EB]" : "hover:bg-[#F9FAFB]"}`}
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

                {eventsQuery.isLoading && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <Clock size={32} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">Loading timeline…</p>
                  </div>
                )}

                {eventsQuery.isError && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <AlertTriangle size={32} className="text-[#EF4444]" />
                    <p className="text-[14px] font-medium text-[#111827]">Timeline could not be loaded</p>
                    <p className="text-[12px] text-[#9CA3AF]">Orion couldn't reach the API.</p>
                    <button
                      onClick={() => eventsQuery.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <RefreshCw size={12} /> Retry
                    </button>
                  </div>
                )}

                {!eventsQuery.isLoading && !eventsQuery.isError && items.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <Clock size={32} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">No timeline events yet.</p>
                    <p className="text-[12px] text-[#D1D5DB]">Run a research session to start collecting signals across your accounts.</p>
                  </div>
                )}

                {!eventsQuery.isLoading && !eventsQuery.isError && items.length > 0 && (
                  (() => {
                    const shown = groups.some(({ events }) => applyFilters(events, activeFilter).length > 0);
                    if (activeFilter !== "all" && !shown) {
                      return (
                        <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                          <Filter size={32} className="text-[#D1D5DB]" />
                          <p className="text-[14px] text-[#9CA3AF]">No events match this filter.</p>
                          <button
                            onClick={() => setActiveFilter("all")}
                            className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                          >
                            Show all events
                          </button>
                        </div>
                      );
                    }
                    return null;
                  })()
                )}

                {groups.map(({ label, events }) => {
                  const filtered = applyFilters(events, activeFilter);
                  if (filtered.length === 0) return null;
                  return <DateGroup key={label} label={label} count={filtered.length} events={filtered} />;
                })}
              </div>

              {/* ── Right: activity summary ── */}
              <div className="col-span-3 space-y-4">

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
                        <span className="text-[10px] text-[#9CA3AF] w-12 text-right">{risk}</span>
                      </div>
                    ))}
                    {!eventsQuery.isLoading && !eventsQuery.isError && topAccounts.length === 0 && (
                      <p className="px-4 py-3 text-[12px] text-[#9CA3AF]">No activity to rank yet.</p>
                    )}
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

// ─── Event card ───────────────────────────────────────────────────────────────

function EventCard({ event }: { event: TimelineItem }) {
  const cfg = KIND_CONFIG[event.kind];
  const pri = PRIORITY_CONFIG[event.priority];
  const KindIcon = cfg.icon;
  return (
    <div className="relative flex gap-4 group">
      <div className="flex flex-col items-center shrink-0">
        <div className="w-9 h-9 rounded-full flex items-center justify-center z-10 shrink-0 border-2" style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}>
          <KindIcon size={15} style={{ color: cfg.color }} />
        </div>
        <div className="w-px flex-1 bg-[#E5E7EB] mt-1" style={{ minHeight: 12 }} />
      </div>

      <div className="flex-1 pb-6 min-w-0">
        <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden hover:shadow-[0px_4px_12px_rgba(0,0,0,0.06)] transition-shadow">
          <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <span className="text-[12px] font-semibold text-[#111827]">{event.company}</span>
              <span className="text-[10px] font-mono text-[#9CA3AF]">{event.companyTag}</span>
              <span className="text-[10px] font-medium rounded-full px-2 py-0.5" style={{ color: cfg.color, backgroundColor: cfg.bg, border: `1px solid ${cfg.border}` }}>
                {cfg.label}
              </span>
              {event.priority !== "low" && (
                <span className="text-[10px] font-medium rounded-full px-2 py-0.5" style={{ color: pri.color, backgroundColor: pri.bg }}>
                  {pri.label}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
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

function DateGroup({ label, count, events }: { label: string; count: number; events: TimelineItem[] }) {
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
      className={`text-[12px] font-medium rounded-full px-3 py-1 border transition-colors whitespace-nowrap ${active ? "bg-[#111827] text-white border-[#111827]" : "bg-white text-[#596374] border-[#E5E7EB] hover:bg-[#F9FAFB]"}`}
    >
      {label}
    </button>
  );
}

// ─── date helpers / stubs ─────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (sameDay) return time;
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${time}`;
}

function applyFilters(events: TimelineItem[], kind: EventKind | "all"): TimelineItem[] {
  const evts = kind === "all" ? events : events.filter((e) => e.kind === kind);
  return [...evts].sort((a, b) => b.date.getTime() - a.date.getTime());
}