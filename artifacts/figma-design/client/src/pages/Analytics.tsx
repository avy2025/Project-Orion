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
  BarChart2,
  ArrowUpRight,
  ChevronDown,
  Building2,
  Zap,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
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
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";

// ─── Revenue trend data ───────────────────────────────────────────────────────

const revenueData = [
  { month: "Feb", pipeline: 28.4, closed: 8.2 },
  { month: "Mar", pipeline: 31.7, closed: 9.8 },
  { month: "Apr", pipeline: 35.2, closed: 11.4 },
  { month: "May", pipeline: 38.9, closed: 10.9 },
  { month: "Jun", pipeline: 41.3, closed: 13.7 },
  { month: "Jul", pipeline: 44.8, closed: 15.2 },
  { month: "Aug", pipeline: 47.2, closed: 16.1 },
];

// ─── Win/loss by competitor ───────────────────────────────────────────────────

const winLossData = [
  { name: "Databricks", wins: 14, losses: 6,  winRate: 70 },
  { name: "AWS Redshift", wins: 18, losses: 4, winRate: 82 },
  { name: "BigQuery",   wins: 11, losses: 7,  winRate: 61 },
  { name: "Redpanda",   wins: 8,  losses: 2,  winRate: 80 },
  { name: "Confluent",  wins: 6,  losses: 3,  winRate: 67 },
];

// ─── Signal-to-close latency ──────────────────────────────────────────────────

const signalCloseData = [
  { signal: "Hiring surge",   days: 42, deals: 14, color: "#22C55E" },
  { signal: "Exec change",    days: 31, deals: 9,  color: "#3B82F6" },
  { signal: "Budget unlock",  days: 18, deals: 22, color: "#8B5CF6" },
  { signal: "Tool eval",      days: 67, deals: 7,  color: "#F59E0B" },
  { signal: "Funding round",  days: 55, deals: 5,  color: "#EC4899" },
];

// ─── Pipeline funnel ──────────────────────────────────────────────────────────

const funnelStages = [
  { stage: "Target",     count: 247, value: "$47.2M",  color: "#111827", pct: 100 },
  { stage: "Engaged",    count: 134, value: "$28.1M",  color: "#3B82F6", pct: 54  },
  { stage: "Discovery",  count: 78,  value: "$19.4M",  color: "#8B5CF6", pct: 32  },
  { stage: "POC / Trial", count: 34, value: "$11.2M",  color: "#F59E0B", pct: 14  },
  { stage: "Negotiation", count: 12, value: "$5.8M",   color: "#16A34A", pct: 5   },
  { stage: "Closed Won",  count: 7,  value: "$2.4M",   color: "#16A34A", pct: 3   },
];

// ─── Monthly signal counts ────────────────────────────────────────────────────

const signalData = [
  { month: "Feb", signals: 34, converted: 8 },
  { month: "Mar", signals: 41, converted: 11 },
  { month: "Apr", signals: 56, converted: 16 },
  { month: "May", signals: 48, converted: 13 },
  { month: "Jun", signals: 72, converted: 21 },
  { month: "Jul", signals: 89, converted: 28 },
];

// ─── Source attribution ───────────────────────────────────────────────────────

const sourceData = [
  { name: "LinkedIn",   value: 34, color: "#3B82F6" },
  { name: "G2 Reviews", value: 22, color: "#8B5CF6" },
  { name: "SEC EDGAR",  value: 18, color: "#F59E0B" },
  { name: "Job Boards", value: 16, color: "#22C55E" },
  { name: "Other",      value: 10, color: "#D1D5DB" },
];

// ─── Top accounts table ───────────────────────────────────────────────────────

const topAccounts = [
  { name: "Snowflake Inc.",    stage: "Negotiation", value: "$420K", signals: 9,  score: 91, trend: "up"   },
  { name: "Stripe Engineering", stage: "POC / Trial", value: "$280K", signals: 6, score: 74, trend: "down" },
  { name: "Cloudflare",        stage: "Discovery",   value: "$195K", signals: 5,  score: 68, trend: "up"   },
  { name: "Figma",             stage: "POC / Trial", value: "$640K", signals: 4,  score: 88, trend: "up"   },
  { name: "NVIDIA",            stage: "Engaged",     value: "$310K", signals: 4,  score: 82, trend: "up"   },
  { name: "Salesforce",        stage: "Discovery",   value: "$175K", signals: 3,  score: 61, trend: "down" },
];

const STAGE_COLOR: Record<string, string> = {
  "Closed Won":   "#16A34A",
  "Negotiation":  "#16A34A",
  "POC / Trial":  "#F59E0B",
  "Discovery":    "#8B5CF6",
  "Engaged":      "#3B82F6",
  "Target":       "#6B7280",
};

// ─── Stats strip ──────────────────────────────────────────────────────────────

const stats = [
  { label: "Total Pipeline",  value: "$47.2M", sub: "↑ 12% vs last mo", icon: DollarSign,  color: "#16A34A", bg: "#F0FDF4", up: true },
  { label: "Win Rate",        value: "72%",    sub: "↑ 4pt vs last Q",  icon: Award,       color: "#8B5CF6", bg: "#FAF5FF", up: true },
  { label: "Avg Deal Size",   value: "$340K",  sub: "↑ 8% vs last Q",   icon: Target,      color: "#3B82F6", bg: "#EFF6FF", up: true },
  { label: "Sales Cycle",     value: "42 days", sub: "↓ 6d vs last Q",  icon: Clock,       color: "#F59E0B", bg: "#FFFBEB", up: true },
  { label: "Signal Coverage", value: "89%",    sub: "Of target accounts", icon: Zap,        color: "#EF4444", bg: "#FEF2F2", up: true },
];

// ─── Custom tooltip ───────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-lg shadow-lg px-3 py-2 text-[12px]">
      <p className="font-semibold text-[#111827] mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>{p.name}: {typeof p.value === "number" && p.value > 100 ? p.value : p.value}{p.dataKey === "pipeline" || p.dataKey === "closed" ? "M" : ""}</p>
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
                    Q3 2026
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Pipeline analytics, win/loss trends, signal attribution, and account performance
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  Q3 2026 <ChevronDown size={12} />
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <RefreshCw size={12} /> Refresh
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Download size={12} /> Export
                </button>
              </div>
            </div>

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
                  <p className="text-[22px] font-semibold text-[#111827] leading-tight">{value}</p>
                  <p className={`text-[10px] mt-0.5 flex items-center gap-0.5 ${up ? "text-[#16A34A]" : "text-[#EF4444]"}`}>
                    {up ? <TrendingUp size={9} /> : <TrendingDown size={9} />} {sub}
                  </p>
                </div>
              ))}
            </div>

            {/* ── Row 1: Funnel + Revenue trend ── */}
            <div className="grid grid-cols-12 gap-4">

              {/* Pipeline funnel */}
              <div className="col-span-4">
                <Card title="Pipeline Funnel">
                  <div className="p-4 space-y-2">
                    {funnelStages.map(({ stage, count, value, color, pct }, i) => (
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
                        {i < funnelStages.length - 1 && (
                          <div className="text-[9px] text-[#9CA3AF] text-right mt-0.5">
                            {Math.round((funnelStages[i + 1].count / count) * 100)}% conversion ↓
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              {/* Revenue trend */}
              <div className="col-span-8">
                <Card
                  title="Pipeline & Closed Revenue — Last 6 Months"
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
                        <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}M`} />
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

              {/* Win/loss by competitor */}
              <div className="col-span-6">
                <Card title="Win / Loss by Competitor">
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
                          <span className="text-[11px] text-[#596374] w-24 shrink-0">{name}</span>
                          <div className="flex-1 h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div className="h-full rounded-full bg-[#16A34A]" style={{ width: `${winRate}%` }} />
                          </div>
                          <span className="text-[11px] font-semibold text-[#111827] w-8 text-right shrink-0">{winRate}%</span>
                          <span className="text-[10px] text-[#9CA3AF] shrink-0">{wins}W · {losses}L</span>
                        </div>
                      ))}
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
                            {sourceData.map(({ color }, i) => <Cell key={i} fill={color} />)}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="flex-1 space-y-1.5">
                        {sourceData.map(({ name, value, color }) => (
                          <div key={name} className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <span className="text-[12px] text-[#596374] flex-1">{name}</span>
                            <span className="text-[12px] font-semibold text-[#111827]">{value}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>

                {/* Activity breakdown */}
                <Card title="Activity Breakdown">
                  <div className="p-4 space-y-3">
                    {[
                      { label: "Signals detected",  value: 89,  total: 100, color: "#F59E0B", count: "89" },
                      { label: "Research briefs",    value: 34,  total: 50,  color: "#3B82F6", count: "34" },
                      { label: "Campaigns sent",     value: 26,  total: 30,  color: "#8B5CF6", count: "26" },
                      { label: "Meetings booked",    value: 39,  total: 50,  color: "#16A34A", count: "39" },
                      { label: "Competitive alerts", value: 14,  total: 20,  color: "#EF4444", count: "14" },
                    ].map(({ label, value, total, color, count }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] text-[#596374]">{label}</span>
                          <span className="text-[12px] font-semibold text-[#111827]">{count}</span>
                        </div>
                        <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${(value / total) * 100}%`, backgroundColor: color }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Quick wins */}
                <Card title="Recommended Actions">
                  <div className="p-3 space-y-2">
                    {[
                      { text: "Follow up on Stripe Engineering POC before Databricks summit", icon: AlertTriangle, color: "#EF4444", urgent: true },
                      { text: "Expand Figma deal — 3 new data team hires detected", icon: CheckCircle, color: "#16A34A", urgent: false },
                      { text: "Re-engage Cloudflare post new CDO onboarding (Sep 1)", icon: Users, color: "#3B82F6", urgent: false },
                    ].map(({ text, icon: Icon, color, urgent }) => (
                      <div key={text} className={`flex items-start gap-2.5 p-2.5 rounded-lg ${urgent ? "bg-[#FEF2F2]" : "bg-[#F9FAFB]"}`}>
                        <Icon size={13} style={{ color }} className="shrink-0 mt-0.5" />
                        <p className="text-[11px] text-[#374151] leading-snug">{text}</p>
                      </div>
                    ))}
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
