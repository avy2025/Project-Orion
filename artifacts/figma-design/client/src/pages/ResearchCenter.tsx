import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { apiRequest } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { WhyButton } from "@/components/ai/WhyExplainer";
import {
  Sparkles,
  Send,
  ChevronRight,
  CheckCircle2,
  Circle,
  Loader2,
  AlertCircle,
  Link2,
  RefreshCw,
  BookOpen,
  Brain,
  Database,
  FileText,
  Star,
  ArrowUpRight,
  Play,
  Plus,
  Cpu,
  Zap,
  CalendarDays,
  Clock,
  Bot,
  X,
  FileOutput,
  type LucideIcon,
} from "lucide-react";

// ─── Api types (mirror the /research/sessions response) ───────────────────────

type ResearchAgent = {
  name: string;
  task: string;
  status: "queued" | "running" | "complete" | "pending";
  progress: number;
  duration: string;
};

type SessionEvent = {
  time: string;
  event: string;
  detail: string;
  type: "session" | "agent" | "data" | "result" | "alert" | "running";
};

type ContradictionMeta = { title: string; detail: string } | null;

type Finding = {
  id: string;
  title: string;
  detail: string;
  confidence: number;
  tag: string;
  tagColor: string;
  factId?: string | null;
  evidenceIds?: string[];
  approved?: boolean;
  rejected?: boolean;
  contradiction?: ContradictionMeta;
};

type EvidenceView = {
  id: string;
  title: string;
  snippet: string;
  source: string;
  date: string;
  relevance: "high" | "medium" | "low";
  url?: string | null;
};

type SourceView = {
  name: string;
  type: string;
  records: number;
  status: "live" | "stale";
  sync: string;
};

type FactView = { fact: string; category: string; verified: boolean; reviewState?: string };

type ConfidenceView = { overall: number; breakdown: Array<{ label: string; score: number }> };

type ContradictionView = {
  title: string;
  detail: string;
  category: string;
  label: string;
  candidateValue: string;
  existingValue: string;
  existingFactId: string;
};

type ResearchSession = {
  id: string;
  planType: string;
  title: string;
  objective: string;
  query?: string | null;
  companyId?: string | null;
  companyName?: string | null;
  status: "queued" | "running" | "complete" | "no_findings" | "incomplete" | "error";
  progress: number;
  elapsedSeconds: number;
  startedAt?: string | null;
  completedAt?: string | null;
  agents?: ResearchAgent[];
  events?: SessionEvent[];
  findings?: Finding[];
  evidence?: EvidenceView[];
  sources?: SourceView[];
  facts?: FactView[];
  confidence?: ConfidenceView;
  contradictions?: ContradictionView[];
  summary?: string | null;
};

type PlanInfo = { type: string; label: string; objective: string };

type SessionListResponse = {
  data: ResearchSession[];
  availablePlans?: PlanInfo[];
};

type SessionResponse = { data: ResearchSession };

type CompanyItem = { id: string; name: string };

const SEEDED_COMPANIES: CompanyItem[] = [
  { id: "acme-snowflake", name: "Snowflake Inc." },
  { id: "acme-databricks", name: "Databricks" },
  { id: "acme-stripe", name: "Stripe" },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDuration(seconds?: number): string {
  if (seconds == null || seconds <= 0) return "0s";
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}h ${m % 60}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

function formatWhen(t?: string): string {
  if (!t) return "—";
  const d = new Date(t);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function statusLabel(status?: string): string {
  switch (status) {
    case "running":
      return "running";
    case "queued":
      return "queued";
    case "complete":
      return "complete";
    case "no_findings":
      return "no findings";
    case "error":
      return "error";
    default:
      return status ?? "idle";
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({
  title,
  icon: Icon,
  children,
  actionLabel,
  badge,
  onAction,
}: {
  title: string;
  icon?: LucideIcon;
  children: React.ReactNode;
  actionLabel?: string;
  badge?: string;
  onAction?: () => void;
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
          <button onClick={onAction} className="text-[11px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
            {actionLabel}
            <ChevronRight size={11} />
          </button>
        )}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function AgentStatusDot({ status }: { status?: string }) {
  if (status === "running") {
    return (
      <span className="flex h-2 w-2 relative">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
      </span>
    );
  }
  if (status === "complete") return <span className="inline-flex rounded-full h-2 w-2 bg-green-500" />;
  if (status === "queued") return <span className="inline-flex rounded-full h-2 w-2 bg-gray-300" />;
  return <span className="inline-flex rounded-full h-2 w-2 bg-amber-400" />;
}

const TIMELINE_ICONS: Record<string, LucideIcon> = {
  session: Play,
  agent: Cpu,
  data: Database,
  result: CheckCircle2,
  alert: AlertCircle,
  running: Loader2,
};

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ResearchCenter() {
  const queryClient = useQueryClient();
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);

  // ── Research History + available plans ──────────────────────────────────────
  const listQuery = useQuery<SessionListResponse, Error>({
    queryKey: ["/api/research/sessions"],
  });
  const sessions = listQuery.data?.data ?? [];
  const availablePlans = listQuery.data?.availablePlans ?? [];

  const listRefetch = () => queryClient.invalidateQueries({ queryKey: ["/api/research/sessions"] });

  // Default to the most recent session.
  const selectedId = activeSessionId ?? sessions[0]?.id ?? null;

  // ── Active session (live polled) ────────────────────────────────────────────
  const sessionQuery = useQuery<SessionResponse, Error>({
    queryKey: ["/api/research/sessions", selectedId],
    enabled: !!selectedId,
    refetchInterval: (query) => {
      const st = query.state.data?.data?.status;
      return st === "running" || st === "queued" ? 1500 : false;
    },
  });
  const session = sessionQuery.data?.data;

  // ── Create a new research session ───────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: async (payload: {
      planType: string;
      title: string;
      objective: string;
      companyId?: string;
      companyName?: string;
      query?: string;
    }) => {
      const res = await apiRequest("POST", "/api/research/sessions", payload);
      return res.json();
    },
    onSuccess: (resp) => {
      const created = resp?.data as ResearchSession;
      setActiveSessionId(created.id);
      setShowNew(false);
      listRefetch();
      queryClient.setQueryData(["/api/research/sessions", created.id], resp);
      toast({ title: "Research started", description: `Session "${created.title}" is running.` });
    },
    onError: (e: Error) => toast({ title: "Start failed", description: e.message, variant: "destructive" }),
  });

  // ── Approve / reject a finding ──────────────────────────────────────────────
  const approveMutation = useMutation({
    mutationFn: (findingId: string) =>
      apiRequest("POST", `/api/research/sessions/${selectedId}/findings/${findingId}/approve`),
    onSuccess: () => {
      if (selectedId) queryClient.invalidateQueries({ queryKey: ["/api/research/sessions", selectedId] });
      listRefetch();
      toast({ title: "Finding approved", description: "KnowledgeFact added to the verified Knowledge Repository." });
    },
    onError: (e: Error) => toast({ title: "Approval failed", description: e.message, variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: (findingId: string) =>
      apiRequest("POST", `/api/research/sessions/${selectedId}/findings/${findingId}/reject`),
    onSuccess: () => {
      if (selectedId) queryClient.invalidateQueries({ queryKey: ["/api/research/sessions", selectedId] });
      listRefetch();
      toast({ title: "Finding rejected", description: "Its KnowledgeFact was archived (never deleted)." });
    },
    onError: (e: Error) => toast({ title: "Rejection failed", description: e.message, variant: "destructive" }),
  });

  // ── Export finalized report to the Content Library ──────────────────────────
  const exportMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/documents/from-research`, { sessionId: selectedId });
      if (!res.ok) throw new Error("Export failed");
      return res.json();
    },
    onSuccess: (resp) => {
      const doc = resp?.data as { title?: string; kind?: string };
      toast({
        title: "Exported to Content Library",
        description: `"${doc?.title ?? "Report"}" (${doc?.kind ?? "document"}) is available in the Repository.`,
      });
      listRefetch();
    },
    onError: (e: Error) => toast({ title: "Export failed", description: e.message, variant: "destructive" }),
  });

  const findings = session?.findings ?? [];
  const evidenceList = session?.evidence ?? [];
  const sourceList = session?.sources ?? [];
  const factList = session?.facts ?? [];
  const agentList = session?.agents ?? [];
  const eventList = session?.events ?? [];
  const confidence = session?.confidence ?? { overall: 0, breakdown: [] };
  const contradictionList = session?.contradictions ?? [];

  const activeAgentCount = agentList.filter((a) => a.status === "running").length;

  // Build a conversational transcript from the session timeline.
  const transcript = useMemo(() => {
    const msgs: Array<{ id: string; role: "user" | "ai"; content: string; time: string; name?: string }> = [];
    msgs.push({
      id: "objective",
      role: "user",
      content: session?.query || session?.objective || "",
      time: formatWhen(session?.startedAt ?? undefined),
    });
    for (const ev of eventList ?? []) {
      msgs.push({
        id: `ev-${ev.event}`,
        role: "ai",
        content: `**${ev.event}** — ${ev.detail}`,
        time: ev.time,
        name: "Orion Research",
      });
    }
    return msgs;
  }, [eventList, session?.query, session?.objective, session?.startedAt]);

  const isLoading = listQuery.isLoading;
  const nothingSelected = !selectedId;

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
                  <h1 className="text-[22px] font-bold text-black tracking-[-0.44px]">AI Research Center</h1>
                  {session?.status === "running" && (
                    <span className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-100 rounded-full text-[11px] font-semibold text-green-700">
                      <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                      {activeAgentCount} agent(s) active
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  {session ? session.title : "AI-powered research workspace — start a new investigation"}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {session?.status === "complete" && (
                  <button
                    onClick={() => exportMutation.mutate()}
                    disabled={exportMutation.isPending}
                    className="h-8 px-3 text-[12px] font-semibold text-white bg-[#0F1117] hover:bg-black rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {exportMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <FileOutput size={12} />}
                    Export to Content Library
                  </button>
                )}
                <button onClick={listRefetch} className="h-8 px-3 text-[12px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5">
                  <RefreshCw size={12} />
                  Refresh
                </button>
                <button onClick={() => setShowNew((v) => !v)} className="h-8 px-3 text-[12px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5">
                  <Plus size={12} />
                  New Session
                </button>
                <button className="h-8 px-3 text-[12px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors flex items-center gap-1.5">
                  <Sparkles size={12} />
                  Export Brief
                </button>
              </div>
            </div>

            {/* ── New Session Panel ────────────────────────────────────────── */}
            {showNew && (
              <div className="mb-4 bg-white border border-indigo-100 rounded-[12px] shadow-[0px_2px_8px_rgba(99,102,241,0.08)] p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles size={15} className="text-indigo-500" />
                    <span className="text-[13px] font-semibold text-black">Start a new investigation</span>
                    <span className="text-[10px] text-[#9CA3AF]">PRD §10.3 · SRS FR-RC-01</span>
                  </div>
                  <button onClick={() => setShowNew(false)} className="w-7 h-7 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F3F4F6]">
                    <X size={14} />
                  </button>
                </div>
                <NewSessionForm plans={availablePlans} submitting={createMutation.isPending} onSubmit={createMutation.mutate} />
              </div>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center h-64 text-[#596374]">
                <Loader2 size={18} className="animate-spin mr-2" /> Loading research center...
              </div>
            ) : listQuery.isError && !session ? (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-10 text-center">
                <AlertCircle size={32} className="mx-auto mb-3 text-red-400" />
                <h2 className="text-[16px] font-semibold text-black mb-1">Research center could not be loaded</h2>
                <p className="text-[13px] text-[#596374] mb-4">Orion couldn't reach the API.</p>
                <button onClick={() => listQuery.refetch()} className="h-9 px-4 text-[13px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] flex items-center gap-1.5 mx-auto">
                  <RefreshCw size={14} /> Retry
                </button>
              </div>
            ) : nothingSelected ? (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-10 text-center">
                <Brain size={32} className="text-indigo-500 mx-auto mb-3" />
                <h2 className="text-[16px] font-semibold text-black mb-1">No research sessions yet</h2>
                <p className="text-[13px] text-[#596374] mb-4">
                  Launch a research plan to investigate a company and synthesize evidence-backed findings.
                </p>
                <button onClick={() => setShowNew(true)} className="h-9 px-4 text-[13px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] flex items-center gap-1.5 mx-auto">
                  <Plus size={14} /> New Session
                </button>
              </div>
            ) : session ? (
              <div className="grid grid-cols-12 gap-4">
                {/* LEFT: Agents + History (col-span-3) */}
                <div className="col-span-3 flex flex-col gap-4">
                  <SectionCard title="Agent Status" icon={Cpu} badge={`${activeAgentCount} active`}>
                    {agentList.length === 0 ? (
                      <p className="text-[11px] text-[#9CA3AF]">Awaiting agent activity…</p>
                    ) : (
                      <div className="space-y-3">
                        {agentList.map((agent) => (
                          <div key={agent.name} className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 min-w-0">
                                <AgentStatusDot status={agent.status} />
                                <span className="text-[11px] font-semibold text-black truncate">{agent.name}</span>
                              </div>
                              <span className="text-[10px] text-[#9CA3AF] shrink-0 ml-1">{agent.duration || "0s"}</span>
                            </div>
                            <p className="text-[10px] text-[#596374] leading-relaxed pl-3.5 truncate">{agent.task}</p>
                            <div className="pl-3.5">
                              <div className="h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
                                <div className={`h-full rounded-full transition-all ${agent.status === "complete" ? "bg-green-500" : "bg-blue-500"}`} style={{ width: `${agent.progress}%` }} />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </SectionCard>

                  <SectionCard title="Conversation History" icon={Clock} actionLabel="All" onAction={listRefetch}>
                    {sessions.length === 0 ? (
                      <p className="text-[11px] text-[#9CA3AF]">No past sessions.</p>
                    ) : (
                      <div className="space-y-2">
                        {sessions.map((s, i) => (
                          <button
                            key={s.id}
                            onClick={() => setActiveSessionId(s.id)}
                            className={`w-full text-left border rounded-lg p-2.5 transition-all ${
                              s.id === selectedId ? "border-indigo-200 bg-indigo-50/40" : "border-[#F3F4F6] hover:bg-[#F9FAFB] hover:border-[#E5E7EB]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5 mb-0.5">
                              <p className="text-[11px] font-semibold text-black leading-snug flex-1 line-clamp-2">{s.title}</p>
                              <span className={`shrink-0 w-1.5 h-1.5 rounded-full mt-1 ${s.status === "complete" ? "bg-green-500" : s.status === "running" ? "bg-blue-500 animate-pulse" : "bg-gray-300"}`} />
                            </div>
                            <p className="text-[10px] text-[#9CA3AF]">
                              {s.companyName ?? s.planType} · {s.id === selectedId ? "active" : formatWhen(s.startedAt ?? undefined)} · {s.findings?.length ?? 0} findings
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </SectionCard>
                </div>

                {/* CENTER: Chat Workspace + Results (col-span-6) */}
                <div className="col-span-6 flex flex-col gap-4">
                  {/* Progress + live banner */}
                  {(session.status === "running" || session.status === "queued") && (
                    <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="flex items-center gap-2 text-[12px] font-semibold text-black">
                          <Loader2 size={13} className="animate-spin text-blue-500" />
                          {session.status === "running" ? "Research in progress…" : "Queued — starting soon…"}
                        </span>
                        <span className="text-[11px] text-[#596374]">{formatDuration(session.elapsedSeconds)} elapsed</span>
                      </div>
                      <div className="h-2 bg-[#F3F4F6] rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${session.progress}%` }} />
                      </div>
                    </div>
                  )}

                  {/* Chat Workspace */}
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden flex flex-col">
                    <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Brain size={14} className="text-indigo-500" />
                        <span className="text-[12px] font-semibold text-[#111827]">AI Chat Workspace</span>
                        <span className="flex items-center gap-1 text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded-full font-medium">
                          <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${session.status === "running" ? "bg-indigo-500" : "bg-green-500"}`} />
                          {session.status === "running" ? "Live session" : session.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-5 space-y-5 min-h-[320px] max-h-[420px]">
                      {transcript.map((msg) => (
                        <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                          <div className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center mt-0.5 ${
                            msg.role === "user" ? "bg-gradient-to-br from-indigo-400 to-purple-500" : "bg-[#0F1117] border border-[#2D3348]"
                          }`}>
                            {msg.role === "user" ? <span className="text-white text-[10px] font-bold">SJ</span> : <Bot size={13} className="text-indigo-400" />}
                          </div>
                          <div className={`flex flex-col gap-1.5 max-w-[85%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                            {msg.role === "ai" && (
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-semibold text-[#374151]">{msg.name}</span>
                                <span className="text-[10px] text-[#9CA3AF]">{msg.time}</span>
                              </div>
                            )}
                            <div className={`rounded-xl px-4 py-3 text-[12px] leading-relaxed ${
                              msg.role === "user" ? "bg-black text-white rounded-tr-sm" : "bg-[#F9FAFB] border border-[#F3F4F6] text-[#111827] rounded-tl-sm"
                            }`}>
                              <div className="whitespace-pre-line">{msg.content}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Research Results */}
                  <SectionCard title="Research Results" icon={BookOpen} badge={`${findings.length} findings`}>
                    {findings.length === 0 ? (
                      <p className="text-[11px] text-[#9CA3AF]">No findings synthesized yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {findings.map((result) => {
                          const isContradicted = Boolean(result.contradiction);
                          return (
                            <div key={result.id} className={`border rounded-lg p-3.5 transition-all ${isContradicted ? "border-amber-100 bg-amber-50/30" : "border-[#F3F4F6] bg-[#FAFAFA]"}`}>
                              <div className="flex items-start justify-between gap-2 mb-1.5">
                                <p className="text-[12px] font-semibold text-black leading-snug">{result.title}</p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {result.contradiction && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-amber-50 text-amber-700 border-amber-100">
                                      <AlertCircle size={9} /> Contradiction
                                    </span>
                                  )}
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${result.tagColor || "bg-blue-50 text-blue-700 border-blue-100"}`}>
                                    {result.tag || "Finding"}
                                  </span>
                                </div>
                              </div>
                              <p className="text-[11px] text-[#596374] leading-relaxed mb-2">{result.detail}</p>
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <div className="h-1 w-16 bg-[#F3F4F6] rounded-full overflow-hidden">
                                    <div className={`h-full rounded-full ${isContradicted ? "bg-amber-500" : "bg-green-500"}`} style={{ width: `${result.confidence}%` }} />
                                  </div>
                                  <span className="text-[10px] text-[#596374]">{result.confidence}% confident</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <WhyButton targetType="research_finding" targetId={result.id} label="Why?" size="xs" />{!result.approved && !result.rejected && (
                                    <>
                                      <button
                                        onClick={() => approveMutation.mutate(result.id)}
                                        disabled={approveMutation.isPending || rejectMutation.isPending}
                                        className="h-6 px-2.5 text-[10px] font-semibold text-white bg-green-600 hover:bg-green-700 rounded-md flex items-center gap-1 transition-colors disabled:opacity-50"
                                      >
                                        <CheckCircle2 size={10} /> Approve
                                      </button>
                                      <button
                                        onClick={() => rejectMutation.mutate(result.id)}
                                        disabled={approveMutation.isPending || rejectMutation.isPending}
                                        className="h-6 px-2.5 text-[10px] font-semibold text-[#596374] border border-[#E5E7EB] hover:border-[#D1D5DB] rounded-md transition-colors disabled:opacity-50"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}
                                  {result.approved && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-green-700">
                                      <CheckCircle2 size={11} /> Approved
                                    </span>
                                  )}
                                  {result.rejected && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#9CA3AF]">
                                      <Circle size={11} /> Rejected
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </SectionCard>
                </div>

                {/* RIGHT: Confidence + Evidence + Sources + Facts (col-span-3) */}
                <div className="col-span-3 flex flex-col gap-4">
                  {/* Confidence */}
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
                              strokeDasharray={`${2 * Math.PI * 38 * ((confidence.overall ?? 0) / 100)} ${2 * Math.PI * 38}`}
                              strokeLinecap="round" />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-[20px] font-bold text-black leading-none">{confidence.overall ?? 0}%</span>
                            <span className="text-[9px] text-[#596374] font-medium mt-0.5">score</span>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-2.5">
                        {(confidence.breakdown ?? []).map((item) => (
                          <div key={item.label}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[11px] text-[#374151]">{item.label}</span>
                              <span className="text-[11px] font-semibold text-black">{item.score}%</span>
                            </div>
                            <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                              <div className="h-full bg-blue-500 rounded-full" style={{ width: `${item.score}%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                      {contradictionList.length > 0 && (
                        <div className="mt-3 border border-amber-100 bg-amber-50/40 rounded-lg p-2.5">
                          <p className="text-[10px] font-semibold text-amber-700 mb-1 flex items-center gap-1">
                            <AlertCircle size={10} /> Contradictions ({contradictionList.length})
                          </p>
                          {contradictionList.map((c, i) => (
                            <p key={i} className="text-[10px] text-[#92400E] leading-relaxed">{c.title}: {c.detail}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Supporting Evidence */}
                  <SectionCard title="Supporting Evidence" icon={FileText} actionLabel="All" onAction={() => {}}>
                    {evidenceList.length === 0 ? (
                      <p className="text-[11px] text-[#9CA3AF]">No evidence gathered yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {evidenceList.map((ev, i) => (
                          <div key={ev.id ?? i} className="pb-3 border-b border-[#F3F4F6] last:border-0 last:pb-0">
                            <div className="flex items-start gap-2 mb-1">
                              <span className={`shrink-0 mt-0.5 w-1.5 h-1.5 rounded-full ${ev.relevance === "high" ? "bg-green-500" : ev.relevance === "medium" ? "bg-blue-400" : "bg-amber-400"}`} />
                              <p className="text-[11px] font-semibold text-black leading-snug">{ev.title}</p>
                            </div>
                            <p className="text-[10px] text-[#596374] leading-relaxed pl-3.5 italic mb-1.5">{ev.snippet}</p>
                            <div className="flex items-center justify-between pl-3.5">
                              <span className="text-[10px] text-[#9CA3AF]">{ev.source} · {ev.date}</span>
                              {ev.url && (
                                <a href={ev.url} target="_blank" rel="noreferrer" className="text-[10px] text-[#596374] hover:text-black flex items-center gap-0.5 transition-colors">
                                  <ArrowUpRight size={11} />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </SectionCard>

                  {/* Sources */}
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                    <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Link2 size={14} className="text-[#596374]" />
                        <span className="text-[12px] font-semibold text-[#111827]">Sources</span>
                      </div>
                      <button onClick={listRefetch} className="text-[11px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                        <RefreshCw size={10} /> Sync
                      </button>
                    </div>
                    <div className="px-4 py-3 space-y-2">
                      {sourceList.length === 0 ? (
                        <p className="text-[11px] text-[#9CA3AF]">No sources consulted yet.</p>
                      ) : (
                        sourceList.map((src) => (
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
                        ))
                      )}
                    </div>
                  </div>

                  {/* Extracted Facts */}
                  <SectionCard title="Extracted Facts" icon={Zap} badge={`${factList.length}`}>
                    {factList.length === 0 ? (
                      <p className="text-[11px] text-[#9CA3AF]">No facts extracted yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {factList.map((item, i) => (
                          <div key={i} className="flex items-start gap-2">
                            {item.verified ? <CheckCircle2 size={12} className="text-green-500 mt-0.5 shrink-0" /> : <Circle size={12} className="text-amber-400 mt-0.5 shrink-0" />}
                            <div className="min-w-0">
                              <p className="text-[11px] text-[#111827] leading-relaxed">{item.fact}</p>
                              <span className="text-[9px] text-[#9CA3AF] uppercase tracking-wide">{item.category}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </SectionCard>
                </div>
              </div>
            ) : sessionQuery.isError && !session ? (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-10 text-center text-[#596374]">
                <AlertCircle size={28} className="mx-auto mb-3 text-red-400" />
                <p className="text-[13px] font-semibold text-black">Session could not be loaded.</p>
                <button onClick={() => sessionQuery.refetch()} className="mt-4 h-8 px-3 text-[12px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] flex items-center gap-1.5 mx-auto">
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            ) : (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-10 text-center text-[#596374]">
                <AlertCircle size={28} className="mx-auto mb-3 text-red-400" />
                <p className="text-[13px]">Session could not be loaded.</p>
              </div>
            )}

            {/* ── Full-width Timeline ───────────────────────────────────────── */}
            {session && eventList.length > 0 && (
              <div className="mt-4 bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <CalendarDays size={14} className="text-[#596374]" />
                    <span className="text-[12px] font-semibold text-[#111827]">Session Timeline</span>
                    <span className="text-[10px] text-[#9CA3AF]">{formatDuration(session.elapsedSeconds)} elapsed</span>
                  </div>
                </div>
                <div className="p-5">
                  <div className="relative">
                    <div className="absolute left-[17px] top-2 bottom-2 w-px bg-[#E5E7EB]" />
                    <div className="space-y-0">
                      {eventList.map((event, i) => {
                        const Icon = TIMELINE_ICONS[event.type] ?? CheckCircle2;
                        const isLast = i === eventList.length - 1;
                        return (
                          <div key={i} className={`flex items-start gap-4 ${isLast ? "" : "pb-4"}`}>
                            <div className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 ${
                              event.type === "running" ? "bg-blue-50 border-blue-200" :
                              event.type === "alert" ? "bg-red-50 border-red-100" :
                              event.type === "result" ? "bg-green-50 border-green-100" :
                              event.type === "agent" ? "bg-indigo-50 border-indigo-100" :
                              event.type === "session" ? "bg-black border-black" : "bg-[#F3F4F6] border-[#E5E7EB]"
                            }`}>
                              <Icon size={13} className={`${
                                event.type === "running" ? "text-blue-500 animate-spin" :
                                event.type === "alert" ? "text-red-500" :
                                event.type === "result" ? "text-green-600" :
                                event.type === "agent" ? "text-indigo-500" :
                                event.type === "session" ? "text-white" : "text-[#596374]"
                              }`} />
                            </div>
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
            )}

          </div>
        </main>
      </div>
    </div>
  );
}

// ─── New Session Form ────────────────────────────────────────────────────────

function NewSessionForm({
  plans,
  submitting,
  onSubmit,
}: {
  plans: PlanInfo[];
  submitting: boolean;
  onSubmit: (payload: { planType: string; title: string; objective: string; companyId: string; companyName: string; query: string }) => void;
}) {
  const effectivePlans: PlanInfo[] =
    plans.length > 0
      ? plans
      : [
          { type: "sales_discovery", label: "Sales Discovery", objective: "Identify buying signals and expansion opportunities." },
          { type: "competitor_analysis", label: "Competitor Analysis", objective: "Evaluate a competitor's positioning and go-to-market." },
          { type: "investment_due_diligence", label: "Investment Due Diligence", objective: "Assess financial health and growth trajectory." },
          { type: "partnership_evaluation", label: "Partnership Evaluation", objective: "Evaluate strategic fit for a partnership." },
          { type: "custom", label: "Custom Research", objective: "Investigate a requested topic across available sources." },
        ];

  const [planType, setPlanType] = useState("custom");
  const [companyId, setCompanyId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [objective, setObjective] = useState("");
  const [query, setQuery] = useState("");

  const selectedCompany = SEEDED_COMPANIES.find((c) => c.id === companyId);
  const selectedPlan = effectivePlans.find((p) => p.type === planType);
  const resolvedCompanyName = selectedCompany?.name ?? companyName.trim();

  const handleSubmit = () => {
    const plan = selectedPlan;
    const title = `${plan?.label ?? "Custom Research"} — ${resolvedCompanyName || "topic"}`;
    const finalObjective = planType === "custom" && objective.trim()
      ? objective.trim()
      : plan?.objective || objective.trim() || `Research the company: ${resolvedCompanyName || "topic"}`;
    onSubmit({
      planType,
      title,
      objective: finalObjective,
      companyId: selectedCompany?.id ?? "",
      companyName: resolvedCompanyName,
      query: query.trim() || finalObjective,
    });
  };

  return (
    <div className="grid grid-cols-12 gap-3">
      <div className="col-span-3">
        <label className="text-[10px] font-semibold text-[#596374] uppercase tracking-wide mb-1 block">Research Plan</label>
        <select value={planType} onChange={(e) => setPlanType(e.target.value)} className="w-full h-9 border border-[#E5E7EB] rounded-lg text-[12px] px-2 bg-white outline-none focus:border-indigo-300">
          {effectivePlans.map((p) => (
            <option key={p.type} value={p.type}>{p.label}</option>
          ))}
        </select>
      </div>
      <div className="col-span-3">
        <label className="text-[10px] font-semibold text-[#596374] uppercase tracking-wide mb-1 block">Target Company</label>
        <input
          list="seeded-companies"
          value={resolvedCompanyName}
          onChange={(e) => {
            setCompanyName(e.target.value);
            const match = SEEDED_COMPANIES.find((c) => c.name.toLowerCase() === e.target.value.toLowerCase());
            setCompanyId(match?.id ?? "");
          }}
          placeholder="Type any company (e.g. NVIDIA, Palantir…)"
          className="w-full h-9 border border-[#E5E7EB] rounded-lg text-[12px] px-2 bg-white outline-none focus:border-indigo-300"
        />
        <datalist id="seeded-companies">
          {SEEDED_COMPANIES.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>
      </div>
      <div className="col-span-6">
        <label className="text-[10px] font-semibold text-[#596374] uppercase tracking-wide mb-1 block">Objective</label>
        <input
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          placeholder={planType === "custom" ? "Describe what to research…" : selectedPlan?.objective}
          className="w-full h-9 border border-[#E5E7EB] rounded-lg text-[12px] px-2 outline-none focus:border-indigo-300"
        />
      </div>
      <div className="col-span-12 flex items-end gap-2">
        <div className="flex-1">
          <label className="text-[10px] font-semibold text-[#596374] uppercase tracking-wide mb-1 block">Query (optional)</label>
          <textarea
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            rows={2}
            placeholder="Ask the AI to research a company, analyze signals, compare competitors..."
            className="w-full border border-[#E5E7EB] rounded-lg text-[12px] p-2 outline-none focus:border-indigo-300 resize-none"
          />
        </div>
        <button onClick={handleSubmit} disabled={submitting} className="shrink-0 h-9 px-4 text-[12px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] flex items-center gap-1.5 disabled:opacity-50">
          {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
          Start Research
        </button>
      </div>
    </div>
  );
}