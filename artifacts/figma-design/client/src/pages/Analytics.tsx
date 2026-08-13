import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ChevronRight,
  Download,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Target,
  Award,
  Users,
  ArrowUpRight,
  ChevronDown,
  Building2,
  Zap,
  CheckCircle,
  Clock,
  AlertTriangle,
  Loader2,
  Filter,
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

// ─── API types (mirror lib/api-spec dashboard payload) ──────────────────────

interface FunnelStage {
  stage: string;
  count: number;
  value: number | null;
  estimated: boolean;
  pct: number;
}

interface MetricCard {
  label: string;
  value: number;
  display: string;
  sub: string;
  icon: string;
  up: boolean;
  estimated: boolean;
}

interface AccountRow {
  name: string;
  stage: string;
  value: number;
  signals: number;
  score: number;
  trend: "up" | "down";
}

interface DashboardOverview {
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
  counters: Record<string, number>;
}

interface DashboardResponse {
  data: DashboardOverview;
}

// ─── Presentation helpers ─────────────────────────────────────────────────────

const STAGE_COLOR: Record<string, string> = {
  "Closed Won":   "#16A34A",
  "Negotiation":  "#16A34A",
  "POC / Trial":  "#F59E0B",
  "Discovery":    "#8B5CF6",
  "Engaged":      "#3B82F6",
  "Target":       "#6B7280",
};

const METRIC_STYLE: Record<string, { icon: typeof DollarSign; color: string; bg: string }> = {
  "Total Pipeline":  { icon: DollarSign,  color: "#16A34A", bg: "#F0FDF4" },
  "Win Rate":        { icon: Award,       color: "#8B5CF6", bg: "#FAF5FF" },
  "Avg Deal Size":   { icon: Target,      color: "#3B82F6", bg: "#EFF6FF" },
  "Sales Cycle":     { icon: Clock,       color: "#F59E0B", bg: "#FFFBEB" },
  "Signal Coverage": { icon: Zap,         color: "#EF4444", bg: "#FEF2F2" },
};

const LATENCY_COLORS = ["#22C55E", "#3B82F6", "#8B5CF6", "#F59E0B", "#EC4899"];

function fmtMoney(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return `$${v}`;
}

function quarterLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Live data";
  const q = Math.floor(d.getMonth() / 3) + 1;
  return `Q${q} ${d.getFullYear()}`;
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-lg shadow-lg px-3 py-2 text-[12px]">
      <p className="font-semibold text-[#111827] mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>{p.name}: {p.value}</p>
      ))}
    </div>
  );
}

// ─── Section card wrapper ─────────────────────────────────────────────────────

function Card({ title, action, children, className = "" }: {
  title: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <div className={`bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden flex flex-col ${className}`}>
      <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">{title}</span>
        {action}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function Analytics() {
  const { data, isLoading, isError, refetch } = useQuery<DashboardResponse, Error>({
    queryKey: ["/api/analytics/dashboard"],
    refetchInterval: 30_000,
  });

  const overview = data?.data;

  // Derived chart data (empty-safe so the layout renders before the first fetch).
  const {
    revenueData,
    winLossData,
    signalCloseData,
    funnelStages,
    signalData,
    sourceData,
    topAccounts,
    stats,
    activityRows,
    recommendations,
  } = useMemo(() => {
    if (!overview) {
      return {
        revenueData: [], winLossData: [], signalCloseData: [], funnelStages: [],
        signalData: [], sourceData: [], topAccounts: [], stats: [],
        activityRows: [], recommendations: [] as { text: string; icon: typeof AlertTriangle; color: string; urgent: boolean }[],
      };
    }
    const revenueData = overview.revenueTrend.map(({ month, pipeline, closed }) => ({ month, pipeline, closed }));
    const winLossData = overview.winLoss;
    const signalCloseData = overview.signalLatency.map(({ signal, days, deals }, i) => ({
      signal, days, deals, color: LATENCY_COLORS[i % LATENCY_COLORS.length],
    }));
    const funnelStages = overview.funnel.map((s) => ({
      stage: s.stage,
      count: s.count,
      value: fmtMoney(s.value ?? 0),
      color: STAGE_COLOR[s.stage] ?? "#6B7280",
      pct: s.pct,
    }));
    const signalData = overview.signalTrend;
    const sourceData = overview.sourceAttribution.map((s) => ({ name: s.name, value: s.pct, color: s.color }));
    const topAccounts = overview.topAccounts.map((a) => ({ ...a, value: fmtMoney(a.value) }));
    const stats = overview.metrics.map((m) => ({
      label: m.label,
      value: m.display,
      sub: m.sub,
      up: m.up,
      ...(METRIC_STYLE[m.label] ?? { icon: Zap, color: "#6B7280", bg: "#F3F4F6" }),
    }));
    const activityRows = overview.activity.map((a) => {
      const max = Math.max(1, ...overview.activity.map((x) => x.value));
      return { label: a.label, value: a.value, color: a.color, pct: Math.round((a.value / max) * 100), count: String(a.value) };
    });
    const recommendations: { text: string; icon: typeof AlertTriangle; color: string; urgent: boolean }[] = [];
    for (const a of overview.topAccounts) {
      if (recommendations.length >= 3) break;
      if (a.trend === "down") {
        recommendations.push({ text: `Re-engage ${a.name} — engagement cooled recently`, icon: AlertTriangle, color: "#EF4444", urgent: true });
      } else if (a.stage === "Discovery" || a.stage === "POC / Trial") {
        recommendations.push({ text: `Advance ${a.name} — ${a.signals} signals active (${a.stage})`, icon: CheckCircle, color: "#16A34A", urgent: false });
      }
    }
    if (recommendations.length === 0 && overview.counters.replies > 0) {
      recommendations.push({
        text: `Follow up on ${overview.counters.replies} live reply/replies across campaigns`, icon: Users, color: "#3B82F6", urgent: false,
      });
    }
    return { revenueData, winLossData, signalCloseData, funnelStages, signalData, sourceData, topAccounts, stats, activityRows, recommendations };
  }, [overview]);

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="analytics" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Analytics</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">Performance Dashboard</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  Performance Dashboard
                  <span className="text-[12px] font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] rounded-full px-2.5 py-0.5">
                    {overview ? quarterLabel(overview.asOf) : "Live data"}
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Real aggregations from campaigns, outreach, knowledge facts, and agent activity
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#9CA3AF]">
                  {isLoading && !overview ? "Loading…" : isError && !overview ? "Load failed" : `${overview?.counters.companies ?? 0} accounts in scope`}
                </span>
                <button
                  onClick={() => refetch()}
                  className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                >
                  {isLoading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Refresh
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Download size={12} /> Export
                </button>
              </div>
            </div>

            {isError && !overview && (
              <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[12px] rounded-lg px-4 py-3">
                Could not load dashboard aggregations. Try refreshing.
              </div>
            )}

            {/* ── Stats strip ── */}
            <div className="grid grid-cols-5 gap-4">
              {stats.map(({ label, value, sub, icon: Icon, color, bg, up }) => (
                <div key={label} className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] px-4 py-3.5">
                  <div className="flex items-center gap-2.5 mb-2">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
                      <Icon size={14} style={{ color }} />
                    </div>
                    <p className="text-[11px] text-[#596374] font-medium leading-tight">{label}</p>
                  </div>
                  <p className="text-[22px] font-semibold text-[#111827] leading-tight">{value || "—"}</p>
                  <p className={`text-[10px] mt-0.5 flex items-center gap-0.5 ${up ? "text-[#16A34A]" : "text-[#EF4444]"}`}>
                    {up ? <TrendingUp size={9} /> : <TrendingDown size={9} />} {sub || "Waiting for data"}
                  </p>
                </div>
              ))}
              {stats.length === 0 && (
                <div className="col-span-5 bg-white border border-[#E5E7EB] rounded-[12px] px-4 py-6 text-[13px] text-[#596374] text-center">
                  {isLoading ? "Aggregating real pipeline metrics…" : "No activity yet — run a campaign or approve research findings to populate the dashboard."}
                </div>
              )}
            </div>

            {/* ── Row 1: Funnel + Revenue trend ── */}
            <div className="grid grid-cols-12 gap-4">

              {/* Pipeline funnel */}
              <div className="col-span-4">
                <Card title="Pipeline Funnel">
                  <div className="p-4 space-y-2">
                    {funnelStages.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 py-8">
                        <Filter size={22} className="text-[#D1D5DB]" />
                        <p className="text-[12px] text-[#9CA3AF] text-center">No pipeline stages yet.</p>
                      </div>
                    ) : (
                    funnelStages.map(({ stage, count, value, color, pct }, i) => (
                      <div key={stage}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] font-medium text-[#374151]">{stage}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[#9CA3AF]">{count} accts</span>
                            <span className="text-[12px] font-semibold text-[#111827]">{value}</span>
                          </div>
                        </div>
                        <div className="h-7 bg-[#F3F4F6] rounded-lg overflow-hidden relative">
                          <div
                            className="h-full rounded-lg flex items-center px-2.5 transition-all"
                            style={{ width: `${pct}%`, backgroundColor: color, opacity: i === 0 ? 0.15 : 0.85 }}
                          />
                          {i > 0 && (
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-white mix-blend-difference">
                              {pct}%
                            </span>
                          )}
                        </div>
                        {i < funnelStages.length - 1 && funnelStages[i + 1].count > 0 && (
                          <div className="text-[9px] text-[#9CA3AF] text-right mt-0.5">
                            {Math.round((funnelStages[i + 1].count / count) * 100)}% conversion ↓
                          </div>
                        )}
                      </div>
                    ))
                    )}
                  </div>
                </Card>
              </div>

              {/* Revenue trend */}
              <div className="col-span-8">
                <Card
                  title="Pipeline & Closed Activity — Last 6 Months"
                  action={
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[#111827]" /><span className="text-[11px] text-[#596374]">Pipeline</span></div>
                      <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[#3B82F6]" /><span className="text-[11px] text-[#596374]">Closed</span></div>
                    </div>
                  }
                >
                  <div className="p-4 pt-2">
                    <ResponsiveContainer width="100%" height={220}>
                      <AreaChart data={revenueData} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
                        <defs>
                          <linearGradient id="gradPipeline" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#111827" stopOpacity={0.08} />
                            <stop offset="95%" stopColor="#111827" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="gradClosed" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.12} />
                            <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                        <Tooltip content={<ChartTooltip />} />
                        <Area type="monotone" dataKey="pipeline" name="Pipeline" stroke="#111827" strokeWidth={2} fill="url(#gradPipeline)" dot={false} />
                        <Area type="monotone" dataKey="closed"   name="Closed"   stroke="#3B82F6" strokeWidth={2} fill="url(#gradClosed)"   dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>
            </div>

            {/* ── Row 2: Win/loss + Signal performance ── */}
            <div className="grid grid-cols-12 gap-4">

              {/* Win/loss by account */}
              <div className="col-span-6">
                <Card title="Win / Loss by Account">
                  <div className="p-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={winLossData} margin={{ top: 0, right: 0, bottom: 0, left: -25 }} barSize={16} barGap={4}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="wins"   name="Wins"   fill="#16A34A" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="losses" name="Losses" fill="#FCA5A5" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="mt-3 space-y-1.5">
                      {winLossData.map(({ name, wins, losses, winRate }) => (
                        <div key={name} className="flex items-center gap-3">
                          <span className="text-[11px] text-[#596374] w-24 truncate shrink-0">{name}</span>
                          <div className="flex-1 h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-[#16A34A]" style={{ width: `${winRate}%` }} />
                          </div>
                          <span className="text-[11px] font-semibold text-[#111827] w-8 text-right shrink-0">{winRate}%</span>
                          <span className="text-[10px] text-[#9CA3AF] shrink-0">{wins}W · {losses}L</span>
                        </div>
                      ))}
                      {winLossData.length === 0 && (
                        <p className="text-[12px] text-[#9CA3AF] text-center py-2">No outreach activity yet.</p>
                      )}
                    </div>
                  </div>
                </Card>
              </div>

              {/* Signal performance */}
              <div className="col-span-6">
                <Card
                  title="Signals Detected vs. Converted"
                  action={
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[#E5E7EB]" /><span className="text-[11px] text-[#596374]">Detected</span></div>
                      <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-[#8B5CF6]" /><span className="text-[11px] text-[#596374]">Converted</span></div>
                    </div>
                  }
                >
                  <div className="p-4">
                    <ResponsiveContainer width="100%" height={200}>
                      <BarChart data={signalData} margin={{ top: 0, right: 0, bottom: 0, left: -25 }} barSize={18} barGap={4}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                        <Tooltip content={<ChartTooltip />} />
                        <Bar dataKey="signals"   name="Detected"  fill="#E5E7EB"  radius={[3, 3, 0, 0]} />
                        <Bar dataKey="converted" name="Converted" fill="#8B5CF6"  radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {signalCloseData.map(({ signal, days, deals, color }) => (
                        <div key={signal} className="bg-[#F9FAFB] rounded-lg p-2.5">
                          <div className="w-2 h-2 rounded-full mb-1.5" style={{ backgroundColor: color }} />
                          <p className="text-[12px] font-semibold text-[#111827]">{days}d</p>
                          <p className="text-[9px] text-[#9CA3AF] leading-tight">{signal}</p>
                          <p className="text-[9px] text-[#9CA3AF]">{deals} deals</p>
                        </div>
                      ))}
                      {signalCloseData.length === 0 && (
                        <p className="text-[12px] text-[#9CA3AF] col-span-3 text-center py-2">No signal→engagement spans yet.</p>
                      )}
                    </div>
                  </div>
                </Card>
              </div>
            </div>

            {/* ── Row 3: Top accounts + Source attribution ── */}
            <div className="grid grid-cols-12 gap-4">

              {/* Top accounts table */}
              <div className="col-span-8">
                <Card
                  title="Top Accounts by Pipeline Value"
                  action={
                    <button className="text-[11px] text-[#3B82F6] flex items-center gap-1">
                      View all <ArrowUpRight size={11} />
                    </button>
                  }
                >
                  <div>
                    {/* Table header */}
                    <div className="grid grid-cols-12 gap-2 px-4 py-2 border-b border-[#F3F4F6]">
                      {["Account", "Stage", "Pipeline", "Signals", "Score", "Trend"].map((h, i) => (
                        <div key={h} className={`text-[10px] font-medium uppercase tracking-wider text-[#9CA3AF] ${
                          i === 0 ? "col-span-4" : i === 1 ? "col-span-2" : "col-span-1 text-center"
                        }`}>{h}</div>
                      ))}
                    </div>
                    {/* Rows */}
                    {topAccounts.map(({ name, stage, value, signals, score, trend }) => (
                      <div key={name} className="grid grid-cols-12 gap-2 px-4 py-3 border-b border-[#F3F4F6] last:border-0 hover:bg-[#FAFAFA] transition-colors cursor-pointer items-center">
                        <div className="col-span-4 flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-[#F3F4F6] flex items-center justify-center shrink-0">
                            <Building2 size={12} className="text-[#9CA3AF]" />
                          </div>
                          <span className="text-[13px] font-medium text-[#111827] truncate">{name}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-[10px] font-medium rounded-full px-2 py-0.5"
                            style={{ color: STAGE_COLOR[stage] || "#6B7280", backgroundColor: (STAGE_COLOR[stage] || "#6B7280") + "15" }}>
                            {stage}
                          </span>
                        </div>
                        <div className="col-span-1 text-center">
                          <span className="text-[13px] font-semibold text-[#111827]">{value}</span>
                        </div>
                        <div className="col-span-1 text-center">
                          <div className="inline-flex items-center gap-1 text-[11px] text-[#596374]">
                            <Zap size={10} className="text-[#F59E0B]" />{signals}
                          </div>
                        </div>
                        <div className="col-span-1 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <div className="w-8 h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                              <div className="h-full rounded-full bg-[#111827]" style={{ width: `${score}%` }} />
                            </div>
                            <span className="text-[11px] font-medium text-[#111827]">{score}</span>
                          </div>
                        </div>
                        <div className="col-span-1 text-center">
                          {trend === "up"
                            ? <TrendingUp size={14} className="text-[#16A34A] mx-auto" />
                            : <TrendingDown size={14} className="text-[#EF4444] mx-auto" />}
                        </div>
                      </div>
                    ))}
                    {topAccounts.length === 0 && (
                      <p className="text-[12px] text-[#9CA3AF] text-center py-4">No accounts ranked yet.</p>
                    )}
                  </div>
                </Card>
              </div>

              {/* Source attribution + activity breakdown */}
              <div className="col-span-4 space-y-4">

                {/* Source donut */}
                <Card title="Signal Source Attribution">
                  <div className="p-4">
                    <div className="flex items-center gap-4">
                      <ResponsiveContainer width={110} height={110}>
                        <PieChart>
                          <Pie data={sourceData} cx="50%" cy="50%" innerRadius={32} outerRadius={52}
                            dataKey="value" paddingAngle={2} strokeWidth={0}>
                            {sourceData.map((_, i) => <Cell key={i} fill={sourceData[i].color} />)}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="flex-1 space-y-1.5">
                        {sourceData.map(({ name, value, color }) => (
                          <div key={name} className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="text-[12px] text-[#596374] flex-1 truncate">{name}</span>
                            <span className="text-[12px] font-semibold text-[#111827]">{value}%</span>
                          </div>
                        ))}
                        {sourceData.length === 0 && (
                          <p className="text-[12px] text-[#9CA3AF]">No evidence collected yet.</p>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Activity breakdown */}
                <Card title="Activity Breakdown">
                  <div className="p-4 space-y-3">
                    {activityRows.map(({ label, value, color, pct, count }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] text-[#596374]">{label}</span>
                          <span className="text-[12px] font-semibold text-[#111827]">{count}</span>
                        </div>
                        <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                        </div>
                      </div>
                    ))}
                    {activityRows.length === 0 && (
                      <p className="text-[12px] text-[#9CA3AF]">No tracked activity yet.</p>
                    )}
                  </div>
                </Card>

                {/* Recommended actions */}
                <Card title="Recommended Actions">
                  <div className="p-3 space-y-2">
                    {recommendations.map(({ text, icon: Icon, color, urgent }) => (
                      <div key={text} className={`flex items-start gap-2.5 p-2.5 rounded-lg ${urgent ? "bg-[#FEF2F2]" : "bg-[#F9FAFB]"}`}>
                        <Icon size={13} style={{ color }} className="shrink-0 mt-0.5" />
                        <p className="text-[11px] text-[#374151] leading-snug">{text}</p>
                      </div>
                    ))}
                    {recommendations.length === 0 && (
                      <p className="text-[12px] text-[#9CA3AF]">No recommendations yet — signals and outreach will surface next steps here.</p>
                    )}
                  </div>
                </Card>

              </div>
            </div>

          </div>
        </main>
      </div>
    </div>
  );
}