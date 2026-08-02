import { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ChevronRight,
  Plus,
  Search,
  Filter,
  MoreHorizontal,
  Mail,
  Play,
  Pause,
  CheckCircle,
  Clock,
  TrendingUp,
  Users,
  Target,
  ArrowUpRight,
  Megaphone,
  CalendarDays,
  BarChart2,
  Zap,
  Edit3,
  Copy,
  Trash2,
  MessageSquare,
  Calendar,
  ChevronDown,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type CampaignStatus = "active" | "paused" | "draft" | "completed";
type CampaignType = "email" | "linkedin" | "abm" | "multi-channel";

interface Campaign {
  id: string;
  name: string;
  status: CampaignStatus;
  type: CampaignType;
  segment: string;
  targetAccounts: number;
  enrolled: number;
  sent: number;
  opens: number;
  replies: number;
  meetings: number;
  openRate: number;
  replyRate: number;
  startDate: string;
  daysRunning: number;
  nextSend?: string;
  aiScore: number;
}

// ─── Config maps ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<CampaignStatus, { label: string; color: string; bg: string; border: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = {
  active:    { label: "Active",    color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", icon: Play },
  paused:    { label: "Paused",    color: "#D97706", bg: "#FFFBEB", border: "#FDE68A", icon: Pause },
  draft:     { label: "Draft",     color: "#6B7280", bg: "#F9FAFB", border: "#E5E7EB", icon: Edit3 },
  completed: { label: "Completed", color: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", icon: CheckCircle },
};

const TYPE_CONFIG: Record<CampaignType, { label: string; color: string; bg: string }> = {
  email:         { label: "Email",         color: "#8B5CF6", bg: "#FAF5FF" },
  linkedin:      { label: "LinkedIn",      color: "#0EA5E9", bg: "#F0F9FF" },
  abm:           { label: "ABM",           color: "#EC4899", bg: "#FDF2F8" },
  "multi-channel": { label: "Multi-channel", color: "#F59E0B", bg: "#FFFBEB" },
};

// ─── Campaign data ────────────────────────────────────────────────────────────

const campaigns: Campaign[] = [
  {
    id: "c1",
    name: "Snowflake Competitive Displacement — Q3 2026",
    status: "active",
    type: "multi-channel",
    segment: "Accounts evaluating Databricks",
    targetAccounts: 47,
    enrolled: 38,
    sent: 312,
    opens: 201,
    replies: 34,
    meetings: 8,
    openRate: 64,
    replyRate: 11,
    startDate: "Jul 14, 2026",
    daysRunning: 19,
    nextSend: "Today · 2:00 PM",
    aiScore: 91,
  },
  {
    id: "c2",
    name: "Enterprise ML Platform — Cortex AI Launch",
    status: "active",
    type: "email",
    segment: "Enterprise data teams · 500+ employees",
    targetAccounts: 120,
    enrolled: 98,
    sent: 784,
    opens: 423,
    replies: 71,
    meetings: 14,
    openRate: 54,
    replyRate: 9,
    startDate: "Jul 21, 2026",
    daysRunning: 12,
    nextSend: "Tomorrow · 9:00 AM",
    aiScore: 83,
  },
  {
    id: "c3",
    name: "Executive QBR Follow-up Sequence",
    status: "active",
    type: "email",
    segment: "C-suite / VP contacts from Q2 QBRs",
    targetAccounts: 24,
    enrolled: 24,
    sent: 96,
    opens: 71,
    replies: 19,
    meetings: 7,
    openRate: 74,
    replyRate: 20,
    startDate: "Jul 28, 2026",
    daysRunning: 5,
    nextSend: "Aug 4 · 8:30 AM",
    aiScore: 96,
  },
  {
    id: "c4",
    name: "Cloudflare Data Platform Expansion",
    status: "paused",
    type: "abm",
    segment: "Cloudflare data engineering team",
    targetAccounts: 8,
    enrolled: 6,
    sent: 42,
    opens: 28,
    replies: 4,
    meetings: 1,
    openRate: 67,
    replyRate: 10,
    startDate: "Jul 10, 2026",
    daysRunning: 23,
    aiScore: 72,
  },
  {
    id: "c5",
    name: "NVIDIA AI Infrastructure — Partnership Play",
    status: "active",
    type: "linkedin",
    segment: "NVIDIA AI platform team + partners",
    targetAccounts: 18,
    enrolled: 14,
    sent: 56,
    opens: 39,
    replies: 9,
    meetings: 3,
    openRate: 70,
    replyRate: 16,
    startDate: "Jul 25, 2026",
    daysRunning: 8,
    nextSend: "Today · 5:00 PM",
    aiScore: 88,
  },
  {
    id: "c6",
    name: "Mid-Market Data Stack — Inbound Nurture",
    status: "draft",
    type: "email",
    segment: "Mid-market · 100-500 employees",
    targetAccounts: 200,
    enrolled: 0,
    sent: 0,
    opens: 0,
    replies: 0,
    meetings: 0,
    openRate: 0,
    replyRate: 0,
    startDate: "—",
    daysRunning: 0,
    aiScore: 65,
  },
  {
    id: "c7",
    name: "Figma Data Team ABM — Q2 Close",
    status: "completed",
    type: "abm",
    segment: "Figma data + analytics team",
    targetAccounts: 12,
    enrolled: 12,
    sent: 108,
    opens: 84,
    replies: 22,
    meetings: 6,
    openRate: 78,
    replyRate: 20,
    startDate: "Jun 1, 2026",
    daysRunning: 60,
    aiScore: 94,
  },
];

// ─── Stats ────────────────────────────────────────────────────────────────────

const stats = [
  { label: "Active Campaigns", value: "5",    sub: "2 paused/draft",  icon: Megaphone,    color: "#8B5CF6", bg: "#FAF5FF" },
  { label: "Emails Sent",      value: "1,398", sub: "Last 30 days",   icon: Mail,         color: "#3B82F6", bg: "#EFF6FF" },
  { label: "Avg Open Rate",    value: "66%",   sub: "↑ 4pt vs last mo", icon: BarChart2, color: "#16A34A", bg: "#F0FDF4" },
  { label: "Avg Reply Rate",   value: "13%",   sub: "↑ 2pt vs last mo", icon: MessageSquare, color: "#F59E0B", bg: "#FFFBEB" },
  { label: "Meetings Booked",  value: "39",    sub: "This quarter",   icon: CalendarDays, color: "#EC4899", bg: "#FDF2F8" },
];

// ─── Performance donut (SVG) ──────────────────────────────────────────────────

function MiniDonut({ value, color, size = 40 }: { value: number; color: string; size?: number }) {
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * (value / 100);
  const cx = size / 2;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="#F3F4F6" strokeWidth="5" />
      <circle cx={cx} cy={cx} r={r} fill="none" stroke={color} strokeWidth="5"
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
    </svg>
  );
}

// ─── Campaign row ─────────────────────────────────────────────────────────────

function CampaignRow({ campaign, selected, onClick }: {
  campaign: Campaign;
  selected: boolean;
  onClick: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const st = STATUS_CONFIG[campaign.status];
  const tp = TYPE_CONFIG[campaign.type];
  const StIcon = st.icon;

  return (
    <div
      onClick={onClick}
      className={`border rounded-[12px] p-4 cursor-pointer transition-all ${
        selected
          ? "border-[#111827] bg-white shadow-[0px_4px_12px_rgba(0,0,0,0.08)]"
          : "border-[#E5E7EB] bg-white hover:shadow-[0px_2px_8px_rgba(0,0,0,0.05)] hover:border-[#D1D5DB]"
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span
              className="text-[10px] font-medium rounded-full px-2 py-0.5 flex items-center gap-1"
              style={{ color: st.color, backgroundColor: st.bg, border: `1px solid ${st.border}` }}
            >
              <StIcon size={9} />
              {st.label}
            </span>
            <span
              className="text-[10px] font-medium rounded-full px-2 py-0.5"
              style={{ color: tp.color, backgroundColor: tp.bg }}
            >
              {tp.label}
            </span>
          </div>
          <p className="text-[13px] font-semibold text-[#111827] leading-snug">{campaign.name}</p>
          <p className="text-[11px] text-[#9CA3AF] mt-0.5 truncate">{campaign.segment}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center justify-center" style={{ width: 40, height: 40 }}>
            <MiniDonut value={campaign.aiScore} color="#111827" size={40} />
            <span className="absolute text-[9px] font-bold text-[#111827]" style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%) rotate(90deg)" }}>
              {campaign.aiScore}
            </span>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); setMenuOpen(!menuOpen); }}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#F3F4F6] text-[#9CA3AF] hover:text-[#374151] transition-colors"
          >
            <MoreHorizontal size={14} />
          </button>
        </div>
      </div>

      {/* Progress bar — enrolled / targets */}
      {campaign.status !== "draft" && (
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-[#9CA3AF]">{campaign.enrolled} enrolled / {campaign.targetAccounts} targeted</span>
            <span className="text-[10px] font-medium text-[#374151]">{Math.round((campaign.enrolled / campaign.targetAccounts) * 100)}%</span>
          </div>
          <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${(campaign.enrolled / campaign.targetAccounts) * 100}%`,
                backgroundColor: campaign.status === "completed" ? "#3B82F6" : campaign.status === "paused" ? "#D97706" : "#16A34A",
              }}
            />
          </div>
        </div>
      )}

      {/* Metrics row */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: "Sent",     value: campaign.sent > 0 ? campaign.sent.toLocaleString() : "—" },
          { label: "Opens",    value: campaign.openRate > 0 ? `${campaign.openRate}%` : "—" },
          { label: "Replies",  value: campaign.replyRate > 0 ? `${campaign.replyRate}%` : "—" },
          { label: "Meetings", value: campaign.meetings > 0 ? String(campaign.meetings) : "—" },
        ].map(({ label, value }) => (
          <div key={label} className="bg-[#F9FAFB] rounded-lg px-2 py-1.5 text-center">
            <p className="text-[13px] font-semibold text-[#111827]">{value}</p>
            <p className="text-[9px] text-[#9CA3AF] uppercase tracking-wide mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Footer */}
      {campaign.status !== "draft" && (
        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#F3F4F6]">
          <span className="text-[11px] text-[#9CA3AF] flex items-center gap-1">
            <Clock size={10} /> Started {campaign.startDate} · {campaign.daysRunning}d running
          </span>
          {campaign.nextSend && (
            <span className="text-[11px] text-[#16A34A] flex items-center gap-1 font-medium">
              <Zap size={10} /> Next: {campaign.nextSend}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const FILTER_TABS = ["All", "Active", "Paused", "Draft", "Completed"] as const;
type FilterTab = typeof FILTER_TABS[number];

export default function Campaigns() {
  const [activeTab, setActiveTab] = useState<FilterTab>("All");
  const [selectedId, setSelectedId] = useState<string>("c1");
  const [searchQuery, setSearchQuery] = useState("");

  const selected = campaigns.find((c) => c.id === selectedId)!;

  const filtered = campaigns.filter((c) => {
    const matchesTab = activeTab === "All" || STATUS_CONFIG[c.status].label === activeTab;
    const matchesSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.segment.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const recentActivity = [
    { text: "Reply from Marcus Liu · Snowflake Displacement", time: "11m ago", icon: MessageSquare, color: "#16A34A" },
    { text: "Meeting booked · Sarah Chen, VP Data · Stripe", time: "1h ago", icon: CalendarDays, color: "#8B5CF6" },
    { text: "Step 3 sent to 24 contacts · QBR Follow-up", time: "2h ago", icon: Mail, color: "#3B82F6" },
    { text: "Campaign paused · Cloudflare Expansion", time: "3h ago", icon: Pause, color: "#D97706" },
    { text: "A/B test winner selected · Subject line B", time: "5h ago", icon: BarChart2, color: "#EC4899" },
  ];

  const upcomingSends = [
    { name: "Competitive Displacement", time: "Today · 2:00 PM", contacts: 12, step: "Step 4" },
    { name: "NVIDIA Partnership Play",  time: "Today · 5:00 PM", contacts: 6,  step: "Step 2" },
    { name: "Enterprise ML Launch",     time: "Tomorrow · 9:00 AM", contacts: 34, step: "Step 3" },
  ];

  const stSelected = STATUS_CONFIG[selected.status];
  const tpSelected = TYPE_CONFIG[selected.type];
  const SelStIcon = stSelected.icon;

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="campaigns" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Campaigns</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">All Campaigns</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  AI-Powered Campaigns
                  <span className="text-[12px] font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] rounded-full px-2.5 py-0.5">
                    5 running
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Automated outreach sequences powered by account intelligence and buying signals
                </p>
              </div>
              <button className="flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                <Plus size={14} /> New Campaign
              </button>
            </div>

            {/* ── Stats strip ── */}
            <div className="grid grid-cols-5 gap-4">
              {stats.map(({ label, value, sub, icon: Icon, color, bg }) => (
                <div key={label} className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] px-4 py-3.5">
                  <div className="flex items-center gap-2.5 mb-2">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
                      <Icon size={14} style={{ color }} />
                    </div>
                    <p className="text-[11px] text-[#596374] font-medium leading-tight">{label}</p>
                  </div>
                  <p className="text-[22px] font-semibold text-[#111827] leading-tight">{value}</p>
                  <p className="text-[10px] text-[#9CA3AF] mt-0.5">{sub}</p>
                </div>
              ))}
            </div>

            {/* ── Body ── */}
            <div className="grid grid-cols-12 gap-5">

              {/* ── Campaign list ── */}
              <div className="col-span-8 space-y-4">

                {/* Tabs + search */}
                <div className="flex items-center gap-3">
                  <div className="flex bg-white border border-[#E5E7EB] rounded-lg p-1 gap-0.5">
                    {FILTER_TABS.map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`text-[12px] font-medium rounded-md px-3 py-1.5 transition-colors ${
                          activeTab === tab
                            ? "bg-[#111827] text-white"
                            : "text-[#596374] hover:text-[#111827] hover:bg-[#F3F4F6]"
                        }`}
                      >
                        {tab}
                        {tab !== "All" && (
                          <span className={`ml-1.5 text-[10px] rounded-full px-1.5 py-0.5 ${activeTab === tab ? "bg-white/20 text-white" : "bg-[#F3F4F6] text-[#9CA3AF]"}`}>
                            {campaigns.filter((c) => STATUS_CONFIG[c.status].label === tab).length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 flex items-center gap-2 bg-white border border-[#E5E7EB] rounded-lg px-3 py-2">
                    <Search size={13} className="text-[#9CA3AF] shrink-0" />
                    <input
                      type="text"
                      placeholder="Search campaigns…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="flex-1 text-[13px] text-[#111827] placeholder-[#9CA3AF] bg-transparent outline-none"
                    />
                  </div>

                  <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white hover:bg-[#F9FAFB] transition-colors">
                    <Filter size={12} /> Filter <ChevronDown size={11} />
                  </button>
                </div>

                {/* Campaign cards */}
                <div className="space-y-3">
                  {filtered.length > 0 ? filtered.map((c) => (
                    <CampaignRow
                      key={c.id}
                      campaign={c}
                      selected={selectedId === c.id}
                      onClick={() => setSelectedId(c.id)}
                    />
                  )) : (
                    <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                      <Megaphone size={32} className="text-[#D1D5DB]" />
                      <p className="text-[14px] text-[#9CA3AF]">No campaigns match this filter</p>
                    </div>
                  )}
                </div>
              </div>

              {/* ── Right sidebar ── */}
              <div className="col-span-4 space-y-4">

                {/* Selected campaign detail */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Campaign Detail</span>
                    <div className="flex items-center gap-1">
                      {[Edit3, Copy].map((Icon, i) => (
                        <button key={i} className="w-6 h-6 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#374151] hover:bg-[#F3F4F6] transition-colors">
                          <Icon size={12} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-medium rounded-full px-2 py-0.5 flex items-center gap-1"
                        style={{ color: stSelected.color, backgroundColor: stSelected.bg, border: `1px solid ${stSelected.border}` }}>
                        <SelStIcon size={9} /> {stSelected.label}
                      </span>
                      <span className="text-[10px] font-medium rounded-full px-2 py-0.5"
                        style={{ color: tpSelected.color, backgroundColor: tpSelected.bg }}>
                        {tpSelected.label}
                      </span>
                    </div>
                    <p className="text-[13px] font-semibold text-[#111827] mb-1 leading-snug">{selected.name}</p>
                    <p className="text-[11px] text-[#9CA3AF] mb-4">{selected.segment}</p>

                    {/* AI score */}
                    <div className="flex items-center gap-3 bg-[#F9FAFB] rounded-lg p-3 mb-4">
                      <div className="relative shrink-0">
                        <MiniDonut value={selected.aiScore} color="#111827" size={44} />
                        <span className="absolute text-[10px] font-bold text-[#111827]"
                          style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%) rotate(90deg)" }}>
                          {selected.aiScore}
                        </span>
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#111827]">AI Performance Score</p>
                        <p className="text-[11px] text-[#9CA3AF]">Based on signals, timing, and engagement</p>
                      </div>
                    </div>

                    {/* Full metrics */}
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      {[
                        { label: "Enrolled",   value: selected.enrolled, color: "#6B7280" },
                        { label: "Sent",       value: selected.sent.toLocaleString(), color: "#3B82F6" },
                        { label: "Opens",      value: selected.openRate > 0 ? `${selected.openRate}%` : "—", color: "#8B5CF6" },
                        { label: "Replies",    value: selected.replyRate > 0 ? `${selected.replyRate}%` : "—", color: "#F59E0B" },
                        { label: "Meetings",   value: selected.meetings, color: "#EC4899" },
                        { label: "Days",       value: selected.daysRunning || "—", color: "#16A34A" },
                      ].map(({ label, value, color }) => (
                        <div key={label} className="bg-[#F9FAFB] rounded-lg px-2.5 py-2 text-center">
                          <p className="text-[14px] font-semibold text-[#111827]">{value}</p>
                          <p className="text-[9px] uppercase tracking-wide font-medium mt-0.5" style={{ color }}>{label}</p>
                        </div>
                      ))}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      {selected.status === "active" ? (
                        <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#374151] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors">
                          <Pause size={12} /> Pause
                        </button>
                      ) : selected.status === "paused" ? (
                        <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#374151] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors">
                          <Play size={12} /> Resume
                        </button>
                      ) : null}
                      <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors">
                        <ArrowUpRight size={12} /> Open
                      </button>
                    </div>
                  </div>
                </div>

                {/* Upcoming sends */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Upcoming Sends</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {upcomingSends.map(({ name, time, contacts, step }) => (
                      <div key={name} className="px-4 py-3 hover:bg-[#FAFAFA] transition-colors cursor-pointer">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <p className="text-[12px] font-medium text-[#111827] leading-snug">{name}</p>
                          <span className="text-[10px] font-medium text-[#8B5CF6] bg-[#FAF5FF] rounded-full px-2 py-0.5 shrink-0">{step}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#9CA3AF]">
                          <Calendar size={10} />
                          <span>{time}</span>
                          <span className="mx-0.5 text-[#E5E7EB]">·</span>
                          <Users size={10} />
                          <span>{contacts} contacts</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent activity */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Recent Activity</span>
                    <button className="text-[11px] text-[#3B82F6]">View all</button>
                  </div>
                  <div className="p-3 space-y-2">
                    {recentActivity.map(({ text, time, icon: Icon, color }) => (
                      <div key={text} className="flex items-start gap-2.5">
                        <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: color + "15" }}>
                          <Icon size={11} style={{ color }} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] text-[#374151] leading-snug">{text}</p>
                          <p className="text-[10px] text-[#9CA3AF] mt-0.5 flex items-center gap-1">
                            <Clock size={9} /> {time}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Performance snapshot */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Performance Benchmarks</span>
                  </div>
                  <div className="p-4 space-y-3">
                    {[
                      { label: "Open rate vs industry",  yours: 66, bench: 42, color: "#16A34A" },
                      { label: "Reply rate vs industry", yours: 13, bench: 8,  color: "#3B82F6" },
                      { label: "Meeting rate",           yours: 39, bench: 28, color: "#8B5CF6" },
                    ].map(({ label, yours, bench, color }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] text-[#596374]">{label}</span>
                          <div className="flex items-center gap-1">
                            <span className="text-[12px] font-semibold text-[#111827]">{yours}%</span>
                            <TrendingUp size={10} style={{ color }} />
                          </div>
                        </div>
                        <div className="relative h-2 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="absolute h-full rounded-full opacity-30" style={{ width: `${bench}%`, backgroundColor: color }} />
                          <div className="absolute h-full rounded-full" style={{ width: `${yours}%`, backgroundColor: color }} />
                        </div>
                        <p className="text-[10px] text-[#9CA3AF] mt-0.5">Industry avg: {bench}%</p>
                      </div>
                    ))}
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
