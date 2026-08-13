import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ChevronRight,
  Plus,
  Bot,
  Play,
  Pause,
  AlertTriangle,
  Clock,
  RefreshCw,
  Activity,
  Database,
  Globe,
  Search,
  Zap,
  TrendingUp,
  BarChart2,
  CheckCircle,
  XCircle,
  Loader,
  MoreHorizontal,
  Settings,
  Terminal,
  ArrowUpRight,
  Cpu,
  MemoryStick,
  Wifi,
  Shield,
  ChevronDown,
  Filter,
  Layers,
  FileText,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

// ─── Api types (mirror GET /agents + GET /agent-tasks) ───────────────────────

type AgentStatus = "idle" | "running" | "queued" | "paused" | "error";

type FleetAgent = {
  id: string;
  key: string;
  name: string;
  role: string;
  description: string;
  status: AgentStatus;
  currentTask: string | null;
  progress: number;
  correlationId: string | null;
  sources: string[];
  version: string;
  cpuPct: number;
  memoryMb: number;
  tasksCompleted: number;
  accuracy: number;
  tasksPerHour: number;
  uptime: number;
  lastRunAt: string | null;
  lastError: string | null;
};

type FleetAgentResponse = { data: FleetAgent[] };

type QueueTask = {
  id: string;
  agentId: string;
  agentKey: string;
  agentName: string;
  type: string;
  description: string;
  status: string;
  progress: number;
  priority: number;
  correlationId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  error: string | null;
};

type QueueResponse = { data: QueueTask[] };

// ─── Config ───────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<AgentStatus, {
  label: string; color: string; bg: string; border: string;
  icon: LucideIcon;
  pulse?: boolean;
}> = {
  running: { label: "Running", color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", icon: Play,          pulse: true },
  idle:    { label: "Idle",    color: "#6B7280", bg: "#F9FAFB", border: "#E5E7EB", icon: Clock,         pulse: false },
  error:   { label: "Error",   color: "#DC2626", bg: "#FEF2F2", border: "#FECACA", icon: XCircle,       pulse: false },
  queued:  { label: "Queued",  color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE", icon: Loader,        pulse: false },
  paused:  { label: "Paused",  color: "#D97706", bg: "#FFFBEB", border: "#FDE68A", icon: Pause,         pulse: false },
};

// Map fluent agent role labels onto a stable icon/color per key.
const KIND_CONFIG: Record<string, { label: string; color: string; bg: string; icon: LucideIcon }> = {
  research:          { label: "Research",      color: "#8B5CF6", bg: "#FAF5FF", icon: Search },
  web_intelligence:  { label: "Intelligence",  color: "#8B5CF6", bg: "#FAF5FF", icon: Globe },
  data_synthesis:    { label: "Synthesis",     color: "#3B82F6", bg: "#EFF6FF", icon: Database },
  fact_verification: { label: "Verification",  color: "#16A34A", bg: "#F0FDF4", icon: Shield },
  documentation:     { label: "Documentation", color: "#0EA5E9", bg: "#F0F9FF", icon: FileText },
  personal_assistant:{ label: "Assistant",     color: "#F59E0B", bg: "#FFFBEB", icon: Sparkles },
  explainability:    { label: "Explainability",color: "#EC4899", bg: "#FDF2F8", icon: Layers },
  pipeline_signal:   { label: "Signal",        color: "#F59E0B", bg: "#FFFBEB", icon: Zap },
  competitive:       { label: "Competitive",   color: "#EF4444", bg: "#FEF2F2", icon: TrendingUp },
  news:              { label: "News",          color: "#EC4899", bg: "#FDF2F8", icon: Activity },
  hiring:            { label: "Hiring",        color: "#22C55E", bg: "#F0FDF4", icon: BarChart2 },
};

const fallbackKind = { label: "Agent", color: "#6B7280", bg: "#F9FAFB", icon: Bot };

// ─── Agent card ───────────────────────────────────────────────────────────────

function AgentCard({ agent, selected, onClick }: {
  agent: FleetAgent; selected: boolean; onClick: () => void;
}) {
  const st = STATUS_CONFIG[agent.status];
  const kd = KIND_CONFIG[agent.key] ?? fallbackKind;
  const StIcon = st.icon;
  const KdIcon = kd.icon;

  return (
    <div
      onClick={onClick}
      className={`border rounded-[12px] p-4 cursor-pointer transition-all ${
        selected
          ? "border-[#111827] bg-white shadow-[0px_4px_12px_rgba(0,0,0,0.08)]"
          : "border-[#E5E7EB] bg-white hover:shadow-[0px_2px_8px_rgba(0,0,0,0.05)] hover:border-[#D1D5DB]"
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: kd.bg }}>
            <KdIcon size={18} style={{ color: kd.color }} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
              <p className="text-[13px] font-semibold text-[#111827]">{agent.name}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="text-[10px] font-medium rounded-full px-2 py-0.5 flex items-center gap-1"
                style={{ color: st.color, backgroundColor: st.bg, border: `1px solid ${st.border}` }}
              >
                {st.pulse && <span className="w-1.5 h-1.5 rounded-full animate-pulse inline-block" style={{ backgroundColor: st.color }} />}
                {!st.pulse && <StIcon size={9} />}
                {st.label}
              </span>
              <span className="text-[10px] font-medium rounded-full px-2 py-0.5" style={{ color: kd.color, backgroundColor: kd.bg }}>
                {kd.label}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] text-[#9CA3AF] font-mono">v{agent.version}</span>
          <button className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#F3F4F6] text-[#9CA3AF] transition-colors">
            <MoreHorizontal size={14} />
          </button>
        </div>
      </div>

      {/* Description */}
      <p className="text-[12px] text-[#596374] leading-relaxed mb-3 line-clamp-2">{agent.description}</p>

      {/* Current task progress */}
      {agent.currentTask && (
        <div className="bg-[#F9FAFB] rounded-lg px-3 py-2.5 mb-3">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[11px] text-[#374151] font-medium flex items-center gap-1.5">
              <Loader size={10} className="text-[#8B5CF6] animate-spin" />
              Active task
            </p>
            <span className="text-[11px] text-[#9CA3AF]">{agent.progress}%</span>
          </div>
          <p className="text-[11px] text-[#596374] mb-2 leading-snug">{agent.currentTask}</p>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
              <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${agent.progress}%` }} />
            </div>
            <span className="text-[10px] font-medium text-[#8B5CF6] shrink-0">{agent.progress}%</span>
          </div>
        </div>
      )}

      {agent.status === "error" && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 mb-3 flex items-start gap-2">
          <AlertTriangle size={13} className="text-[#DC2626] shrink-0 mt-0.5" />
          <p className="text-[11px] text-[#DC2626]">{agent.lastError || "Agent reported an error on its last task."}</p>
        </div>
      )}

      {/* Metrics row */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: "Accuracy",  value: `${agent.accuracy}%` },
          { label: "Tasks/hr",  value: agent.tasksPerHour > 0 ? String(agent.tasksPerHour) : "—" },
          { label: "Total",     value: agent.tasksCompleted.toLocaleString() },
          { label: "Uptime",    value: `${agent.uptime}%` },
        ].map(({ label, value }) => (
          <div key={label} className="bg-[#F9FAFB] rounded-lg px-2 py-1.5 text-center">
            <p className="text-[12px] font-semibold text-[#111827]">{value}</p>
            <p className="text-[9px] text-[#9CA3AF] uppercase tracking-wide mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#F3F4F6]">
        <span className="text-[11px] text-[#9CA3AF] flex items-center gap-1">
          <Clock size={10} /> {agent.lastRunAt ? new Date(agent.lastRunAt).toLocaleString() : "Never run"}
        </span>
        <div className="flex items-center gap-1.5">
          {agent.sources.slice(0, 2).map((s) => (
            <span key={s} className="text-[10px] bg-[#F3F4F6] text-[#6B7280] rounded px-1.5 py-0.5">{s}</span>
          ))}
          {agent.sources.length > 2 && (
            <span className="text-[10px] text-[#9CA3AF]">+{agent.sources.length - 2}</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const STATUS_TABS = ["All", "Running", "Idle", "Error"] as const;
type StatusTab = typeof STATUS_TABS[number];

export default function Agents() {
  const [activeTab, setActiveTab] = useState<StatusTab>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // ── Live fleet + task queue (FR-ORC-01) ────────────────────────────────────
  const fleetQuery = useQuery<FleetAgentResponse, Error>({
    queryKey: ["/api/agents"],
    refetchInterval: 3000,
  });
  const queueQuery = useQuery<QueueResponse, Error>({
    queryKey: ["/api/agent-tasks"],
    refetchInterval: 3000,
  });

  const agents = fleetQuery.data?.data ?? [];
  const tasks = queueQuery.data?.data ?? [];

  const selectedId_ = selectedId ?? agents[0]?.id ?? null;
  const selected = agents.find((a) => a.id === selectedId_) ?? null;

  const filtered = agents.filter((a) => {
    if (activeTab === "All") return true;
    if (activeTab === "Running") return a.status === "running";
    if (activeTab === "Idle") return a.status === "idle" || a.status === "queued" || a.status === "paused";
    if (activeTab === "Error") return a.status === "error";
    return true;
  });

  const tabCount = (tab: StatusTab) => {
    if (tab === "All") return agents.length;
    if (tab === "Running") return agents.filter((a) => a.status === "running").length;
    if (tab === "Idle") return agents.filter((a) => ["idle","queued","paused"].includes(a.status)).length;
    if (tab === "Error") return agents.filter((a) => a.status === "error").length;
    return 0;
  };

  // ── Stats strip (live) ─────────────────────────────────────────────────────
  const runningCount = agents.filter((a) => a.status === "running").length;
  const totalTasks = agents.reduce((s, a) => s + a.tasksCompleted, 0);
  const avgAccuracy = agents.length
    ? Math.round(agents.reduce((s, a) => s + a.accuracy, 0) / agents.length)
    : 0;
  const activeTasks = tasks.filter((t) => t.status === "running" || t.status === "queued").length;
  const errorCount = agents.filter((a) => a.status === "error").length;

  const stats = [
    { label: "Active Agents",   value: String(runningCount),            sub: `${agents.length - runningCount} idle/queued`, icon: Bot,        color: "#8B5CF6", bg: "#FAF5FF" },
    { label: "Tasks Completed", value: totalTasks.toLocaleString(),      sub: "All time",                                 icon: CheckCircle, color: "#16A34A", bg: "#F0FDF4" },
    { label: "Avg Accuracy",    value: `${avgAccuracy}%`,                sub: "Across all agents",                          icon: Shield,      color: "#3B82F6", bg: "#EFF6FF" },
    { label: "Active Tasks",    value: String(activeTasks),              sub: "In the queue",                              icon: Database,    color: "#F59E0B", bg: "#FFFBEB" },
    { label: "Errors",          value: String(errorCount),               sub: "Last run",                                  icon: Zap,         color: "#EF4444", bg: "#FEF2F2" },
  ];

  const loading = fleetQuery.isLoading;
  const kd = selected ? (KIND_CONFIG[selected.key] ?? fallbackKind) : fallbackKind;
  const st = selected ? STATUS_CONFIG[selected.status] : STATUS_CONFIG.idle;
  const KdIcon = kd.icon;

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="agents" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Agents</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">AI Agent Fleet</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  AI Agent Fleet
                  {runningCount > 0 ? (
                    <span className="text-[12px] font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] rounded-full px-2.5 py-0.5 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse inline-block" />
                      {runningCount} running
                    </span>
                  ) : (
                    <span className="text-[12px] font-medium bg-[#F9FAFB] text-[#6B7280] border border-[#E5E7EB] rounded-full px-2.5 py-0.5">
                      {agents.length} agents idle
                    </span>
                  )}
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Autonomous AI agents collecting, synthesising, and verifying account intelligence
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Settings size={12} /> Configure
                </button>
                <button className="flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                  <Plus size={14} /> New Agent
                </button>
              </div>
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

              {/* ── Agent list ── */}
              <div className="col-span-8 space-y-4">

                {/* Tab bar */}
                <div className="flex items-center gap-3">
                  <div className="flex bg-white border border-[#E5E7EB] rounded-lg p-1 gap-0.5">
                    {STATUS_TABS.map((tab) => {
                      const count = tabCount(tab);
                      return (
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
                            <span className={`ml-1.5 text-[10px] rounded-full px-1.5 py-0.5 ${
                              activeTab === tab ? "bg-white/20 text-white" : "bg-[#F3F4F6] text-[#9CA3AF]"
                            }`}>{count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white hover:bg-[#F9FAFB] transition-colors">
                    <Filter size={12} /> Filter <ChevronDown size={11} />
                  </button>
                  <button className="ml-auto flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white hover:bg-[#F9FAFB] transition-colors">
                    <RefreshCw size={12} /> Refresh all
                  </button>
                </div>

                {/* Agent cards grid */}
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-[12px] text-[#9CA3AF]">
                    <Loader size={14} className="animate-spin text-[#8B5CF6]" /> Loading agent fleet…
                  </div>
                ) : fleetQuery.isError ? (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] px-4 py-10 flex flex-col items-center gap-3 text-center">
                    <AlertTriangle size={24} className="text-[#EF4444]" />
                    <p className="text-[13px] font-medium text-[#111827]">Agent fleet could not be loaded</p>
                    <p className="text-[12px] text-[#9CA3AF]">Orion couldn't reach the API. The fleet auto-refreshes, so it may recover on its own.</p>
                    <button
                      onClick={() => fleetQuery.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <RefreshCw size={12} /> Retry
                    </button>
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] px-4 py-10 text-center text-[12px] text-[#9CA3AF]">
                    No agents match this filter. Run a research investigation to see orchestrated activity.
                  </div>
                ) : (
                <div className="grid grid-cols-2 gap-3">
                  {filtered.map((a) => (
                    <AgentCard
                      key={a.id}
                      agent={a}
                      selected={selectedId_ === a.id}
                      onClick={() => setSelectedId(a.id)}
                    />
                  ))}
                </div>
                )}
              </div>

              {/* ── Right panel ── */}
              <div className="col-span-4 space-y-4">

                {/* Selected agent detail */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Agent Detail</span>
                    <div className="flex items-center gap-1">
                      {[Settings, Terminal].map((Icon, i) => (
                        <button key={i} className="w-6 h-6 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#374151] hover:bg-[#F3F4F6] transition-colors">
                          <Icon size={12} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p-4">
                    {!selected ? (
                      <p className="text-[11px] text-[#9CA3AF]">Select an agent to view details.</p>
                    ) : (
                      <>
                      <div className="flex items-center gap-3 mb-4">
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: kd.bg }}>
                        <KdIcon size={22} style={{ color: kd.color }} />
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#111827] leading-snug">{selected.name}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-medium rounded-full px-2 py-0.5 flex items-center gap-1"
                            style={{ color: st.color, backgroundColor: st.bg, border: `1px solid ${st.border}` }}>
                            {st.pulse && <span className="w-1.5 h-1.5 rounded-full animate-pulse inline-block" style={{ backgroundColor: st.color }} />}
                            {st.label}
                          </span>
                          <span className="text-[10px] text-[#9CA3AF] font-mono">v{selected.version}</span>
                        </div>
                      </div>
                    </div>

                    {/* Resource meters */}
                    <div className="grid grid-cols-2 gap-2 mb-4">
                      <div className="bg-[#F9FAFB] rounded-lg p-2.5">
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <Cpu size={11} className="text-[#8B5CF6]" />
                          <span className="text-[10px] text-[#596374] font-medium">CPU</span>
                          <span className="ml-auto text-[11px] font-semibold text-[#111827]">{selected.cpuPct}%</span>
                        </div>
                        <div className="h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-[#8B5CF6]" style={{ width: `${selected.cpuPct}%` }} />
                        </div>
                      </div>
                      <div className="bg-[#F9FAFB] rounded-lg p-2.5">
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <MemoryStick size={11} className="text-[#3B82F6]" />
                          <span className="text-[10px] text-[#596374] font-medium">Memory</span>
                          <span className="ml-auto text-[11px] font-semibold text-[#111827]">{selected.memoryMb}MB</span>
                        </div>
                        <div className="h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-[#3B82F6]" style={{ width: `${Math.min((selected.memoryMb / 512) * 100, 100)}%` }} />
                        </div>
                      </div>
                      <div className="bg-[#F9FAFB] rounded-lg p-2.5">
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <Shield size={11} className="text-[#16A34A]" />
                          <span className="text-[10px] text-[#596374] font-medium">Accuracy</span>
                          <span className="ml-auto text-[11px] font-semibold text-[#111827]">{selected.accuracy}%</span>
                        </div>
                        <div className="h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-[#16A34A]" style={{ width: `${selected.accuracy}%` }} />
                        </div>
                      </div>
                      <div className="bg-[#F9FAFB] rounded-lg p-2.5">
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <Wifi size={11} className="text-[#F59E0B]" />
                          <span className="text-[10px] text-[#596374] font-medium">Uptime</span>
                          <span className="ml-auto text-[11px] font-semibold text-[#111827]">{selected.uptime}%</span>
                        </div>
                        <div className="h-1.5 bg-[#E5E7EB] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-[#F59E0B]" style={{ width: `${selected.uptime}%` }} />
                        </div>
                      </div>
                    </div>

                    {/* Data sources */}
                    <div className="mb-4">
                      <p className="text-[10px] text-[#9CA3AF] uppercase tracking-wider font-medium mb-2">Data Sources</p>
                      <div className="flex flex-wrap gap-1.5">
                        {selected.sources.map((s) => (
                          <span key={s} className="text-[11px] bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB] rounded-md px-2 py-0.5">{s}</span>
                        ))}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex gap-2">
                      {selected.status === "running" ? (
                        <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#374151] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors">
                          <Pause size={12} /> Pause
                        </button>
                      ) : selected.status === "error" ? (
                        <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#FECACA] text-[#DC2626] bg-[#FEF2F2] rounded-lg py-2 hover:bg-[#FEE2E2] transition-colors">
                          <RefreshCw size={12} /> Restart
                        </button>
                      ) : (
                        <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#374151] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors">
                          <Play size={12} /> Start
                        </button>
                      )}
                      <button className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors">
                        <ArrowUpRight size={12} /> View logs
                      </button>
                    </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Task queue */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Task Queue</span>
                    <span className="text-[11px] text-[#9CA3AF]">{tasks.filter((t) => t.status === "running" || t.status === "queued").length} pending</span>
                  </div>
                  {queueQuery.isError ? (
                    <div className="px-4 py-6 text-[11px] text-[#EF4444] text-center">
                      Task queue could not be loaded.{" "}
                      <button onClick={() => queueQuery.refetch()} className="underline hover:no-underline font-medium">Retry</button>
                    </div>
                  ) : tasks.length === 0 ? (
                    <div className="px-4 py-6 text-[11px] text-[#9CA3AF] text-center">No agent tasks in the queue yet. Run a research investigation to see orchestrated tasks.</div>
                  ) : (
                  <div className="divide-y divide-[#F3F4F6]">
                    {tasks.slice(0, 6).map((t) => {
                      const priorityLabel = t.priority >= 5 ? "HIGH" : t.priority >= 3 ? "MED" : "LOW";
                      return (
                      <div key={t.id} className="px-4 py-2.5 hover:bg-[#FAFAFA] transition-colors cursor-pointer">
                        <div className="flex items-start justify-between gap-2 mb-0.5">
                          <p className="text-[12px] font-medium text-[#111827] leading-snug">{t.description}</p>
                          <span className={`text-[9px] font-semibold rounded px-1.5 py-0.5 shrink-0 ${
                            priorityLabel === "HIGH" ? "bg-[#FEF2F2] text-[#DC2626]" :
                            priorityLabel === "MED"  ? "bg-[#EFF6FF] text-[#2563EB]" :
                                                  "bg-[#F9FAFB] text-[#6B7280]"
                          }`}>{priorityLabel}</span>
                        </div>
                        <p className="text-[10px] text-[#9CA3AF]">{t.agentName} · {t.status}{t.progress > 0 ? ` · ${t.progress}%` : ""}</p>
                      </div>
                      );
                    })}
                  </div>
                  )}
                </div>

                {/* System log (derived from the structured task queue) */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Agent Activity Log</span>
                    <span className="text-[11px] text-[#9CA3AF]">{tasks.length} tasks</span>
                  </div>
                  <div className="bg-[#0F1117] rounded-b-[12px] p-3 space-y-1.5 font-mono">
                    {tasks.slice(0, 8).map((t) => {
                      const level = t.status === "error" ? "ERROR" : t.status === "running" || t.status === "queued" ? "INFO" : "DONE";
                      const color = level === "ERROR" ? "#EF4444" : level === "INFO" ? "#22C55E" : "#3B82F6";
                      const time = t.startedAt ? new Date(t.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
                      return (
                        <div key={t.id} className="flex items-start gap-2 text-[10px] leading-relaxed">
                          <span className="text-[#4B5563] shrink-0">{time}</span>
                          <span className="shrink-0 font-bold" style={{ color: level === "ERROR" ? "#EF4444" : level === "INFO" ? "#22C55E" : "#3B82F6" }}>{level}</span>
                          <span className="text-[#9CA3AF]">{t.agentName}: {t.description}{t.error ? ` — ${t.error}` : ""}</span>
                        </div>
                      );
                    })}
                    {tasks.length === 0 && (
                      <div className="text-[10px] text-[#4B5563]">No agent activity yet.</div>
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
