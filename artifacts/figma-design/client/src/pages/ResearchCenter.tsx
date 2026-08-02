import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  Sparkles,
  Send,
  Search,
  Clock,
  ChevronRight,
  CheckCircle2,
  Circle,
  Loader2,
  AlertCircle,
  Link2,
  RefreshCw,
  BookOpen,
  Brain,
  Globe,
  Database,
  FileText,
  Star,
  ArrowUpRight,
  Play,
  Pause,
  SkipForward,
  Plus,
  ChevronDown,
  MoreHorizontal,
  Cpu,
  Zap,
  Filter,
  SlidersHorizontal,
  CalendarDays,
  User,
  Bot,
} from "lucide-react";
import { useState } from "react";

// ─── Mock Data ────────────────────────────────────────────────────────────────

const currentSession = {
  title: "Snowflake vs. Databricks — Competitive displacement analysis",
  company: "Snowflake Inc.",
  startedAt: "Today, 9:02 AM",
  duration: "41 min",
  status: "running",
};

const conversationHistory = [
  {
    id: 1,
    title: "Snowflake funding + leadership Q4 intent",
    company: "Snowflake Inc.",
    date: "Yesterday",
    messageCount: 14,
    status: "complete",
  },
  {
    id: 2,
    title: "Databricks market share — cloud data platform",
    company: "Databricks",
    date: "Jul 30",
    messageCount: 9,
    status: "complete",
  },
  {
    id: 3,
    title: "Salesforce CRM contract renewal signals",
    company: "Salesforce",
    date: "Jul 28",
    messageCount: 22,
    status: "complete",
  },
  {
    id: 4,
    title: "NVIDIA AI infrastructure spend 2025",
    company: "NVIDIA",
    date: "Jul 25",
    messageCount: 7,
    status: "archived",
  },
];

const chatMessages = [
  {
    id: 1,
    role: "user",
    content:
      "Run a competitive analysis between Snowflake and Databricks. I need to understand switching costs, key differentiators, and any signals that Snowflake accounts might be evaluating Databricks as an alternative.",
    timestamp: "9:02 AM",
  },
  {
    id: 2,
    role: "ai",
    content:
      "Starting competitive analysis for Snowflake vs. Databricks. I'll run three parallel research threads: (1) product differentiation and feature parity, (2) customer sentiment and review signals from G2 and Gartner Peer Insights, and (3) recent hiring and go-to-market signals from both companies.",
    timestamp: "9:02 AM",
    agentName: "Orion Research",
    thinking: false,
  },
  {
    id: 3,
    role: "ai",
    content:
      "**Product differentiation** — Snowflake leads on multi-cloud data sharing and governance (Horizon). Databricks leads on ML/AI workloads via MLflow and Unity Catalog. The key battleground is the unified lakehouse architecture: Databricks' Delta Lake vs. Snowflake's Iceberg support (added Q3 2024).\n\nKey switching signal: Accounts that have materially grown their ML/AI footprint in the last 6 months are 3× more likely to evaluate Databricks. Snowflake's response has been the Cortex AI suite, launched Feb 2024.",
    timestamp: "9:08 AM",
    agentName: "Orion Research",
    thinking: false,
    sources: ["Gartner Peer Insights", "G2 Crowd", "Snowflake Q2 Earnings"],
  },
  {
    id: 4,
    role: "user",
    content:
      "What's the switching cost profile? And are there any specific Snowflake accounts in our pipeline showing Databricks evaluation signals?",
    timestamp: "9:14 AM",
  },
  {
    id: 5,
    role: "ai",
    content:
      "**Switching cost analysis** — High for pure analytics workloads (SQL-heavy, BI dashboards): migration effort estimated at 4–8 months, $400K–$1.2M in professional services. Moderate for ML workloads: Databricks migration is faster (6–10 weeks) due to Python/Spark portability.\n\n**Pipeline signals detected** — Scanning your 47 active accounts against Databricks hiring + event signals:\n\n• **Stripe Engineering** — 3 ML Platform Engineer roles posted citing Databricks Lakehouse (last 14 days)\n• **Cloudflare** — VP of Data registered for Databricks Data + AI Summit 2025\n• **Figma** — GitHub repos show new Delta Lake dependencies added 3 weeks ago\n\nRecommendation: Prioritize Stripe Engineering. Their ML hiring surge + Databricks job language suggests active evaluation. Window is 30–60 days before a POC is formalized.",
    timestamp: "9:23 AM",
    agentName: "Orion Research",
    thinking: false,
    sources: ["LinkedIn Jobs API", "GitHub Signal", "Databricks Events"],
    highlight: true,
  },
  {
    id: 6,
    role: "ai",
    content: "Synthesizing final competitive brief... cross-referencing 12 data sources.",
    timestamp: "9:41 AM",
    agentName: "Orion Research",
    thinking: true,
  },
];

const researchResults = [
  {
    title: "Databricks is winning on ML/AI workloads",
    detail:
      "Accounts with >40% ML workload mix show 3× higher Databricks consideration. Snowflake Cortex AI partially closes the gap but lags on native model training.",
    confidence: 94,
    tag: "Product Risk",
    tagColor: "bg-red-50 text-red-700 border-red-100",
  },
  {
    title: "3 pipeline accounts show active Databricks signals",
    detail:
      "Stripe, Cloudflare, and Figma all show hiring or event-based signals pointing to a Databricks evaluation. Combined ARR at risk: ~$4.2M.",
    confidence: 88,
    tag: "Pipeline Risk",
    tagColor: "bg-amber-50 text-amber-700 border-amber-100",
  },
  {
    title: "Switching cost protects SQL-heavy accounts",
    detail:
      "Pure analytics accounts (SQL/BI-dominant) have 4–8 month migration timelines. These accounts are low churn risk for 12–18 months.",
    confidence: 91,
    tag: "Retention Signal",
    tagColor: "bg-green-50 text-green-700 border-green-100",
  },
  {
    title: "Snowflake Iceberg support neutralizes storage lock-in objection",
    detail:
      "Open table format support (GA Q3 2024) removes a major Databricks talking point. Use this in competitive plays against Delta Lake arguments.",
    confidence: 96,
    tag: "Competitive Response",
    tagColor: "bg-blue-50 text-blue-700 border-blue-100",
  },
];

const supportingEvidence = [
  {
    title: "Gartner Peer Insights: Cloud Database Management Systems 2025",
    snippet:
      '"Databricks is increasingly cited by reviewers as the preferred platform for unified analytics + AI, while Snowflake remains the leader for pure SQL/BI workloads."',
    source: "Gartner",
    date: "Jun 2025",
    relevance: "high",
    url: "#",
  },
  {
    title: "Snowflake Q2 FY2025 Earnings Call Transcript",
    snippet:
      '"We are seeing increasing competition from Databricks in accounts with significant ML workloads. The Cortex AI launch is our strategic response to close this gap."',
    source: "SEC EDGAR",
    date: "Aug 2025",
    relevance: "high",
    url: "#",
  },
  {
    title: "LinkedIn: Stripe Engineering — 14 open roles mentioning Databricks",
    snippet:
      "Senior ML Platform Engineer (3 openings): 'Experience with Databricks Lakehouse, Delta Lake, and MLflow required...'",
    source: "LinkedIn Jobs",
    date: "2d ago",
    relevance: "high",
    url: "#",
  },
  {
    title: "G2 Crowd: Snowflake vs. Databricks Comparison — 847 reviews",
    snippet:
      '"Snowflake wins on ease of use and governance; Databricks wins on Python-native ML and real-time streaming."',
    source: "G2 Crowd",
    date: "1w ago",
    relevance: "medium",
    url: "#",
  },
];

const extractedFacts = [
  { fact: "Databricks raised $500M Series I at $62B valuation (Feb 2024)", category: "Funding", verified: true },
  { fact: "Snowflake Cortex AI launched Feb 2024 — native LLM inference on Snowflake data", category: "Product", verified: true },
  { fact: "Databricks Unity Catalog GA in 2023 — direct competitor to Snowflake Horizon", category: "Product", verified: true },
  { fact: "Stripe Engineering posted 14 Databricks-specific ML roles in last 30 days", category: "Signal", verified: true },
  { fact: "Snowflake Iceberg support went GA in Q3 2024 (open table format)", category: "Product", verified: true },
  { fact: "Databricks Data + AI Summit 2025 saw 80% YoY growth in attendees", category: "Market", verified: false },
  { fact: "Average Snowflake → Databricks migration takes 4–8 months for SQL-heavy stacks", category: "Switching Cost", verified: true },
  { fact: "Cloudflare VP of Data registered for Databricks Summit 2025", category: "Signal", verified: true },
];

const timeline = [
  { time: "9:02 AM", event: "Research session started", detail: "Query: Snowflake vs. Databricks competitive analysis", type: "session", icon: Play },
  { time: "9:02 AM", event: "3 agent threads spawned", detail: "Product analysis · Customer sentiment · GTM signals", type: "agent", icon: Cpu },
  { time: "9:04 AM", event: "G2 and Gartner data ingested", detail: "847 Snowflake reviews + 391 Databricks reviews processed", type: "data", icon: Database },
  { time: "9:08 AM", event: "Product differentiation brief generated", detail: "Lakehouse architecture analysis complete — 4 key differentiators identified", type: "result", icon: FileText },
  { time: "9:14 AM", event: "Pipeline scan triggered", detail: "Scanning 47 active accounts for Databricks evaluation signals", type: "agent", icon: Search },
  { time: "9:19 AM", event: "3 at-risk accounts identified", detail: "Stripe Engineering, Cloudflare, Figma — combined $4.2M ARR at risk", type: "alert", icon: AlertCircle },
  { time: "9:23 AM", event: "Switching cost analysis complete", detail: "High for SQL workloads (4–8 months). Moderate for ML (6–10 weeks).", type: "result", icon: CheckCircle2 },
  { time: "9:41 AM", event: "Final synthesis in progress", detail: "Cross-referencing 12 sources for confidence scoring...", type: "running", icon: Loader2 },
];

const agentStatus = [
  {
    name: "Web Intelligence Agent",
    task: "Scanning LinkedIn, G2, and Gartner for competitive signals",
    status: "running",
    progress: 78,
    duration: "12m 34s",
    icon: Globe,
  },
  {
    name: "Data Synthesis Agent",
    task: "Merging product comparison data from 8 sources",
    status: "complete",
    progress: 100,
    duration: "6m 18s",
    icon: Brain,
  },
  {
    name: "Fact Verification Agent",
    task: "Cross-checking 8 extracted facts for accuracy",
    status: "running",
    progress: 62,
    duration: "4m 51s",
    icon: CheckCircle2,
  },
  {
    name: "Pipeline Signal Agent",
    task: "Monitoring 47 accounts for Databricks evaluation signals",
    status: "complete",
    progress: 100,
    duration: "3m 42s",
    icon: Zap,
  },
];

const researchQueue = [
  { id: 1, title: "Stripe Engineering — full account intelligence brief", company: "Stripe", priority: "high", eta: "~8 min", queued: "2m ago" },
  { id: 2, title: "Cloudflare VP Data — LinkedIn + event signal deep-dive", company: "Cloudflare", priority: "high", eta: "~5 min", queued: "5m ago" },
  { id: 3, title: "Databricks GTM motion — EMEA expansion signals", company: "Databricks", priority: "medium", eta: "~12 min", queued: "8m ago" },
  { id: 4, title: "Figma data infrastructure — GitHub + job signal analysis", company: "Figma", priority: "medium", eta: "~6 min", queued: "12m ago" },
];

const confidenceScore = {
  overall: 91,
  breakdown: [
    { label: "Source Quality", score: 96, color: "bg-green-500" },
    { label: "Data Freshness", score: 93, color: "bg-green-500" },
    { label: "Fact Verification", score: 85, color: "bg-blue-500" },
    { label: "Coverage Depth", score: 88, color: "bg-blue-500" },
    { label: "Pipeline Accuracy", score: 79, color: "bg-amber-500" },
  ],
};

const sources = [
  { name: "G2 Crowd", type: "Reviews", records: 847, status: "live", sync: "1h ago" },
  { name: "Gartner Peer Insights", type: "Analyst", records: 42, status: "live", sync: "6h ago" },
  { name: "LinkedIn Jobs API", type: "Hiring", records: 214, status: "live", sync: "30m ago" },
  { name: "SEC EDGAR", type: "Financial", records: 8, status: "live", sync: "1d ago" },
  { name: "GitHub Signal", type: "Tech Stack", records: 31, status: "live", sync: "2h ago" },
  { name: "Databricks Events", type: "Intent", records: 19, status: "stale", sync: "3d ago" },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({
  title,
  icon: Icon,
  children,
  action,
  actionLabel,
  badge,
}: {
  title: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
  action?: () => void;
  actionLabel?: string;
  badge?: string;
}) {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
      <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {Icon && <Icon size={14} className="text-[#596374]" />}
          <span className="text-[12px] font-semibold text-[#111827]">{title}</span>
          {badge && (
            <span className="text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-1.5 py-0.5 rounded-full font-semibold">
              {badge}
            </span>
          )}
        </div>
        {actionLabel && (
          <button onClick={action} className="text-[11px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
            {actionLabel}
            <ChevronRight size={11} />
          </button>
        )}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function AgentStatusDot({ status }: { status: string }) {
  if (status === "running") return <span className="flex h-2 w-2 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" /><span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" /></span>;
  if (status === "complete") return <span className="inline-flex rounded-full h-2 w-2 bg-green-500" />;
  if (status === "queued") return <span className="inline-flex rounded-full h-2 w-2 bg-gray-300" />;
  return <span className="inline-flex rounded-full h-2 w-2 bg-amber-400" />;
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ResearchCenter() {
  const [inputValue, setInputValue] = useState("");

  const suggestedPrompts = [
    "What are the top 3 buying signals from Stripe Engineering this week?",
    "Compare Snowflake vs. Databricks switching costs for ML-heavy accounts",
    "Summarize recent leadership changes at our top 10 open opportunities",
  ];

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="research" />

      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />

        <main className="flex-1 overflow-y-auto">
          <div className="p-5 max-w-[1600px] mx-auto">

            {/* ── Page Header ──────────────────────────────────────────────── */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-[#596374] mb-1.5">
                  <span>Research</span>
                  <ChevronRight size={11} />
                  <span className="text-black font-medium">AI Research Center</span>
                </div>
                <div className="flex items-center gap-3">
                  <h1 className="text-[22px] font-bold text-black tracking-[-0.44px]">
                    AI Research Center
                  </h1>
                  <span className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-100 rounded-full text-[11px] font-semibold text-green-700">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                    4 agents active
                  </span>
                </div>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  AI-powered research workspace · {currentSession.title}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button className="h-8 px-3 text-[12px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5">
                  <SlidersHorizontal size={12} />
                  Configure
                </button>
                <button className="h-8 px-3 text-[12px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5">
                  <Plus size={12} />
                  New Session
                </button>
                <button className="h-8 px-3 text-[12px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors flex items-center gap-1.5">
                  <Sparkles size={12} />
                  Export Brief
                </button>
              </div>
            </div>

            {/* ── Stats Strip ──────────────────────────────────────────────── */}
            <div className="grid grid-cols-5 gap-3 mb-4">
              {[
                { label: "Session Duration", value: "41 min", sub: "Started 9:02 AM", icon: Clock },
                { label: "Sources Scanned", value: "12", sub: "847 data points ingested", icon: Database },
                { label: "Facts Extracted", value: "8", sub: "7 verified · 1 pending", icon: FileText },
                { label: "Accounts Flagged", value: "3", sub: "$4.2M ARR at risk", icon: AlertCircle },
                { label: "Confidence Score", value: "91%", sub: "High quality research", icon: Star },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="bg-white border border-[#E5E7EB] rounded-[12px] p-3.5 shadow-[0px_1px_2px_rgba(0,0,0,0.02)]">
                    <div className="flex items-center gap-1.5 mb-1">
                      <Icon size={12} className="text-[#596374]" />
                      <p className="text-[10px] font-medium text-[#596374] uppercase tracking-[0.44px]">{s.label}</p>
                    </div>
                    <p className="text-[20px] font-semibold text-black tracking-[-0.2px]">{s.value}</p>
                    <p className="text-[11px] text-[#596374] mt-0.5">{s.sub}</p>
                  </div>
                );
              })}
            </div>

            {/* ── Main 3-column grid ───────────────────────────────────────── */}
            <div className="grid grid-cols-12 gap-4">

              {/* LEFT: Queue + Agents + History (col-span-3) */}
              <div className="col-span-3 flex flex-col gap-4">

                {/* Research Queue */}
                <SectionCard title="Research Queue" icon={Filter} badge={`${researchQueue.length}`}>
                  <div className="space-y-2.5">
                    {researchQueue.map((item, i) => (
                      <div key={item.id} className="border border-[#F3F4F6] rounded-lg p-2.5 bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB] transition-all">
                        <div className="flex items-start justify-between gap-1.5 mb-1">
                          <p className="text-[11px] font-semibold text-black leading-snug flex-1">{item.title}</p>
                          <span className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                            item.priority === "high" ? "bg-red-50 text-red-700 border-red-100" : "bg-amber-50 text-amber-700 border-amber-100"
                          }`}>
                            {item.priority}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-[#9CA3AF]">{item.company} · {item.queued}</span>
                          <span className="text-[10px] text-[#596374] font-medium">{item.eta}</span>
                        </div>
                        {i === 0 && (
                          <div className="mt-2 h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div className="h-full w-0 bg-blue-500 rounded-full" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <button className="w-full mt-3 h-7 border border-dashed border-[#E5E7EB] rounded-lg text-[11px] text-[#596374] hover:text-black hover:border-[#D1D5DB] transition-colors flex items-center justify-center gap-1.5">
                    <Plus size={11} />
                    Add to queue
                  </button>
                </SectionCard>

                {/* Agent Status */}
                <SectionCard title="Agent Status" icon={Cpu} badge="4 active">
                  <div className="space-y-3">
                    {agentStatus.map((agent) => {
                      const Icon = agent.icon;
                      return (
                        <div key={agent.name} className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                              <AgentStatusDot status={agent.status} />
                              <span className="text-[11px] font-semibold text-black truncate">{agent.name}</span>
                            </div>
                            <span className="text-[10px] text-[#9CA3AF] shrink-0 ml-1">{agent.duration}</span>
                          </div>
                          <p className="text-[10px] text-[#596374] leading-relaxed pl-3.5 truncate">{agent.task}</p>
                          <div className="pl-3.5">
                            <div className="h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${agent.status === "complete" ? "bg-green-500" : "bg-blue-500"}`}
                                style={{ width: `${agent.progress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SectionCard>

                {/* Conversation History */}
                <SectionCard title="Conversation History" icon={Clock} actionLabel="All" action={() => {}}>
                  <div className="space-y-2">
                    {conversationHistory.map((session) => (
                      <button
                        key={session.id}
                        className="w-full text-left border border-[#F3F4F6] rounded-lg p-2.5 hover:bg-[#F9FAFB] hover:border-[#E5E7EB] transition-all"
                      >
                        <div className="flex items-start justify-between gap-1.5 mb-0.5">
                          <p className="text-[11px] font-semibold text-black leading-snug flex-1 line-clamp-2">{session.title}</p>
                          <span className={`shrink-0 w-1.5 h-1.5 rounded-full mt-1 ${session.status === "complete" ? "bg-green-500" : "bg-gray-300"}`} />
                        </div>
                        <p className="text-[10px] text-[#9CA3AF]">{session.company} · {session.date} · {session.messageCount} msgs</p>
                      </button>
                    ))}
                  </div>
                </SectionCard>
              </div>

              {/* CENTER: Chat Workspace (col-span-6) */}
              <div className="col-span-6 flex flex-col gap-4">

                {/* Chat Workspace */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden flex flex-col">
                  {/* Chat header */}
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Brain size={14} className="text-indigo-500" />
                      <span className="text-[12px] font-semibold text-[#111827]">AI Chat Workspace</span>
                      <span className="flex items-center gap-1 text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded-full font-medium">
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-pulse" />
                        Live session
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button className="w-7 h-7 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F3F4F6] transition-colors">
                        <Pause size={13} />
                      </button>
                      <button className="w-7 h-7 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F3F4F6] transition-colors">
                        <MoreHorizontal size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Messages */}
                  <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-[420px] max-h-[520px]">
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                        {/* Avatar */}
                        <div className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center mt-0.5 ${
                          msg.role === "user"
                            ? "bg-gradient-to-br from-indigo-400 to-purple-500"
                            : "bg-[#0F1117] border border-[#2D3348]"
                        }`}>
                          {msg.role === "user"
                            ? <span className="text-white text-[10px] font-bold">SJ</span>
                            : <Bot size={13} className="text-indigo-400" />}
                        </div>

                        {/* Bubble */}
                        <div className={`flex flex-col gap-1.5 max-w-[85%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                          {msg.role === "ai" && (
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-semibold text-[#374151]">{msg.agentName}</span>
                              <span className="text-[10px] text-[#9CA3AF]">{msg.timestamp}</span>
                            </div>
                          )}

                          <div className={`rounded-xl px-4 py-3 text-[12px] leading-relaxed ${
                            msg.role === "user"
                              ? "bg-black text-white rounded-tr-sm"
                              : msg.thinking
                              ? "bg-[#F3F4F6] text-[#596374] border border-[#E5E7EB] rounded-tl-sm"
                              : msg.highlight
                              ? "bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100 text-[#111827] rounded-tl-sm"
                              : "bg-[#F9FAFB] border border-[#F3F4F6] text-[#111827] rounded-tl-sm"
                          }`}>
                            {msg.thinking ? (
                              <div className="flex items-center gap-2">
                                <Loader2 size={12} className="animate-spin text-[#596374]" />
                                <span className="italic">{msg.content}</span>
                              </div>
                            ) : (
                              <div className="whitespace-pre-line">{msg.content}</div>
                            )}
                          </div>

                          {/* Sources for AI messages */}
                          {msg.sources && (
                            <div className="flex flex-wrap gap-1 px-1">
                              {msg.sources.map((s) => (
                                <span key={s} className="inline-flex items-center gap-1 text-[9px] text-[#596374] bg-[#F3F4F6] border border-[#E5E7EB] px-1.5 py-0.5 rounded-md">
                                  <Link2 size={8} />
                                  {s}
                                </span>
                              ))}
                            </div>
                          )}

                          {msg.role === "user" && (
                            <span className="text-[10px] text-[#9CA3AF]">{msg.timestamp}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Prompt Input */}
                  <div className="border-t border-[#E5E7EB] p-4">
                    {/* Suggested prompts */}
                    <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
                      {suggestedPrompts.map((p, i) => (
                        <button
                          key={i}
                          onClick={() => setInputValue(p)}
                          className="shrink-0 text-[10px] text-[#596374] border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-white hover:border-[#D1D5DB] rounded-lg px-2.5 py-1.5 transition-colors text-left max-w-[220px] truncate"
                        >
                          {p}
                        </button>
                      ))}
                    </div>

                    {/* Input row */}
                    <div className="flex items-end gap-2">
                      <div className="flex-1 bg-[#F7F8FA] border border-[#E5E7EB] rounded-xl px-4 py-2.5 focus-within:border-[#9CA3AF] focus-within:bg-white transition-all">
                        <textarea
                          value={inputValue}
                          onChange={(e) => setInputValue(e.target.value)}
                          placeholder="Ask the AI to research a company, analyze signals, compare competitors..."
                          className="w-full bg-transparent text-[13px] text-black placeholder-[#9CA3AF] resize-none outline-none leading-relaxed min-h-[40px] max-h-[120px]"
                          rows={2}
                        />
                        <div className="flex items-center justify-between mt-1.5">
                          <div className="flex items-center gap-2">
                            <button className="text-[10px] text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                              <Sparkles size={11} />
                              AI Suggest
                            </button>
                            <button className="text-[10px] text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                              <Search size={11} />
                              Deep Research
                            </button>
                          </div>
                          <span className="text-[10px] text-[#9CA3AF]">⏎ to send</span>
                        </div>
                      </div>
                      <button className="w-9 h-9 bg-black hover:bg-[#1F2937] rounded-xl flex items-center justify-center transition-colors shrink-0">
                        <Send size={14} className="text-white" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Research Results */}
                <SectionCard title="Research Results" icon={BookOpen} badge={`${researchResults.length} findings`}>
                  <div className="space-y-3">
                    {researchResults.map((result, i) => (
                      <div key={i} className={`border rounded-lg p-3.5 transition-all ${
                        i === 0 ? "border-red-100 bg-red-50/30" : "border-[#F3F4F6] bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB]"
                      }`}>
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <p className="text-[12px] font-semibold text-black leading-snug">{result.title}</p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${result.tagColor}`}>
                              {result.tag}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#596374] leading-relaxed mb-2">{result.detail}</p>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <div className="h-1 w-16 bg-[#F3F4F6] rounded-full overflow-hidden">
                              <div className="h-full bg-green-500 rounded-full" style={{ width: `${result.confidence}%` }} />
                            </div>
                            <span className="text-[10px] text-[#596374]">{result.confidence}% confident</span>
                          </div>
                          <button className="text-[11px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                            View evidence <ArrowUpRight size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>

              {/* RIGHT: Evidence + Confidence + Sources + Facts (col-span-3) */}
              <div className="col-span-3 flex flex-col gap-4">

                {/* Confidence Score */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center gap-2">
                    <Star size={14} className="text-[#596374]" />
                    <span className="text-[12px] font-semibold text-[#111827]">Confidence Score</span>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-center mb-4">
                      <div className="relative w-24 h-24">
                        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                          <circle cx="48" cy="48" r="38" fill="none" stroke="#F3F4F6" strokeWidth="8" />
                          <circle cx="48" cy="48" r="38" fill="none" stroke="#3B82F6" strokeWidth="8"
                            strokeDasharray={`${2 * Math.PI * 38 * (confidenceScore.overall / 100)} ${2 * Math.PI * 38}`}
                            strokeLinecap="round" />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-[20px] font-bold text-black leading-none">{confidenceScore.overall}%</span>
                          <span className="text-[9px] text-[#596374] font-medium mt-0.5">score</span>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2.5">
                      {confidenceScore.breakdown.map((item) => (
                        <div key={item.label}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[11px] text-[#374151]">{item.label}</span>
                            <span className="text-[11px] font-semibold text-black">{item.score}%</span>
                          </div>
                          <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div className={`h-full ${item.color} rounded-full`} style={{ width: `${item.score}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Supporting Evidence */}
                <SectionCard title="Supporting Evidence" icon={FileText} actionLabel="All" action={() => {}}>
                  <div className="space-y-3">
                    {supportingEvidence.map((ev, i) => (
                      <div key={i} className="pb-3 border-b border-[#F3F4F6] last:border-0 last:pb-0">
                        <div className="flex items-start gap-2 mb-1">
                          <span className={`shrink-0 mt-0.5 w-1.5 h-1.5 rounded-full ${ev.relevance === "high" ? "bg-green-500" : "bg-amber-400"}`} />
                          <p className="text-[11px] font-semibold text-black leading-snug">{ev.title}</p>
                        </div>
                        <p className="text-[10px] text-[#596374] leading-relaxed pl-3.5 italic mb-1.5">{ev.snippet}</p>
                        <div className="flex items-center justify-between pl-3.5">
                          <span className="text-[10px] text-[#9CA3AF]">{ev.source} · {ev.date}</span>
                          <button className="text-[10px] text-[#596374] hover:text-black flex items-center gap-0.5 transition-colors">
                            <ArrowUpRight size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* Sources */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Link2 size={14} className="text-[#596374]" />
                      <span className="text-[12px] font-semibold text-[#111827]">Sources</span>
                    </div>
                    <button className="text-[11px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                      <RefreshCw size={10} /> Sync
                    </button>
                  </div>
                  <div className="px-4 py-3 space-y-2">
                    {sources.map((src) => (
                      <div key={src.name} className="flex items-center justify-between py-1.5 border-b border-[#F9FAFB] last:border-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${src.status === "live" ? "bg-green-500" : "bg-amber-400"}`} />
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-black truncate">{src.name}</p>
                            <p className="text-[9px] text-[#9CA3AF]">{src.type} · {src.records} records</p>
                          </div>
                        </div>
                        <span className="text-[9px] text-[#9CA3AF] shrink-0 ml-2">{src.sync}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Extracted Facts */}
                <SectionCard title="Extracted Facts" icon={Zap} badge={`${extractedFacts.length}`}>
                  <div className="space-y-2">
                    {extractedFacts.map((item, i) => (
                      <div key={i} className="flex items-start gap-2">
                        {item.verified
                          ? <CheckCircle2 size={12} className="text-green-500 mt-0.5 shrink-0" />
                          : <Circle size={12} className="text-amber-400 mt-0.5 shrink-0" />}
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#111827] leading-relaxed">{item.fact}</p>
                          <span className="text-[9px] text-[#9CA3AF] uppercase tracking-wide">{item.category}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            </div>

            {/* ── Full-width Timeline ───────────────────────────────────────── */}
            <div className="mt-4 bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
              <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CalendarDays size={14} className="text-[#596374]" />
                  <span className="text-[12px] font-semibold text-[#111827]">Session Timeline</span>
                  <span className="text-[10px] text-[#9CA3AF]">{currentSession.duration} · {currentSession.startedAt}</span>
                </div>
                <button className="text-[11px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                  Full history <ChevronRight size={11} />
                </button>
              </div>
              <div className="p-5">
                <div className="relative">
                  {/* Vertical line */}
                  <div className="absolute left-[17px] top-2 bottom-2 w-px bg-[#E5E7EB]" />

                  <div className="space-y-0">
                    {timeline.map((event, i) => {
                      const Icon = event.icon;
                      const isLast = i === timeline.length - 1;
                      return (
                        <div key={i} className="flex items-start gap-4 pb-4 last:pb-0">
                          {/* Icon */}
                          <div className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 ${
                            event.type === "running"
                              ? "bg-blue-50 border-blue-200"
                              : event.type === "alert"
                              ? "bg-red-50 border-red-100"
                              : event.type === "result"
                              ? "bg-green-50 border-green-100"
                              : event.type === "agent"
                              ? "bg-indigo-50 border-indigo-100"
                              : event.type === "session"
                              ? "bg-black border-black"
                              : "bg-[#F3F4F6] border-[#E5E7EB]"
                          }`}>
                            <Icon size={13} className={`${
                              event.type === "running" ? "text-blue-500 animate-spin" :
                              event.type === "alert" ? "text-red-500" :
                              event.type === "result" ? "text-green-600" :
                              event.type === "agent" ? "text-indigo-500" :
                              event.type === "session" ? "text-white" :
                              "text-[#596374]"
                            }`} />
                          </div>

                          {/* Content */}
                          <div className="flex-1 pt-1.5 min-w-0">
                            <div className="flex items-center gap-3 flex-wrap">
                              <span className="text-[12px] font-semibold text-black">{event.event}</span>
                              <span className="text-[10px] text-[#9CA3AF]">{event.time}</span>
                            </div>
                            <p className="text-[11px] text-[#596374] mt-0.5 leading-relaxed">{event.detail}</p>
                          </div>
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
