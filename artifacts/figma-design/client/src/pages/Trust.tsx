import { useQuery } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ShieldCheck,
  Lock,
  FileSearch,
  Bot,
  CheckCircle2,
  AlertTriangle,
  GitMerge,
  RefreshCw,
  Fingerprint,
  ServerCog,
  Activity,
  Loader2,
} from "lucide-react";

interface Health {
  connections: Record<string, number>;
  totalConnections: number;
  totalSyncs: number;
  syncsByStatus: Record<string, number>;
  openConflicts: number;
  lastSync: {
    id: string;
    status: string;
    message: string | null;
    recordsRead: number;
    recordsCreated: number;
    recordsUpdated: number;
    conflictsDetected: number;
    createdAt: string;
  } | null;
  needsAttention: boolean;
  oauthConfigured: boolean;
}

interface Usage {
  users: { total: number; active30d: number; roles: Record<string, number> };
  ai: { researchSessions: number; agentTasks: number; estimatedCostUsd: number | null };
  integrations: { totalSyncs: number; totalConflicts: number; openConflicts: number };
  notifications: { unread: number };
  audit: { totalEvents: number };
}

const COMMITMENTS = [
  {
    icon: Lock,
    color: "#16A34A",
    bg: "#F0FDF4",
    title: "Every AI output is human-approved by default",
    body: "AI-generated outreach sits in pending_approval until a human reviewer approves it (FR-OUT-02). The org's AI automation policy — manual, low-risk auto, or full auto — is set explicitly by an admin (FR-ADM-03).",
  },
  {
    icon: FileSearch,
    color: "#3B82F6",
    bg: "#EFF6FF",
    title: "Everything is explainable",
    body: "Every recommendation links to the evidence behind it — sources, confidence scores, and the reasoning trail. No black-box decisions (FR-XAI-01).",
  },
  {
    icon: Fingerprint,
    color: "#8B5CF6",
    bg: "#FAF5FF",
    title: "Every action is audited, nothing is deleted",
    body: "Significant activity — including permission changes, config changes, approvals, and integration syncs — is recorded in an immutable, tamper-evident audit log (FR-SEC-03). Data is archived, never hard-deleted.",
  },
  {
    icon: GitMerge,
    color: "#DC2626",
    bg: "#FEF2F2",
    title: "CRM conflicts are never resolved silently",
    body: "When Orion and your CRM disagree, no value is overwritten without an explicit decision. Conflicts sit in the Resolution Center until a person resolves them (UC-03).",
  },
  {
    icon: Bot,
    color: "#F59E0B",
    bg: "#FFFBEB",
    title: "AI usage is transparent",
    body: "Every research session, agent task, and AI-generated artifact is visible on the Agent Fleet and in your admin usage dashboard. You always know what the AI did and when.",
  },
  {
    icon: ServerCog,
    color: "#0EA5E9",
    bg: "#F0F9FF",
    title: "Tenant isolation is enforced at the data layer",
    body: "Every query is scoped to your organization. Cross-tenant access is structurally prevented (SRS §14.10), and role-based access control fails closed (SRS §14.2).",
  },
];

function timeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function Trust() {
  const health = useQuery<{ data: Health }>({ queryKey: ["/api/integrations/health"] });
  const usage = useQuery<{ data: Usage }>({ queryKey: ["/api/admin/usage"] });

  const h = health.data?.data as Health | undefined;
  const u = usage.data?.data as Usage | undefined;
  const loading = health.isLoading || usage.isLoading;
  const failed = health.isError || usage.isError;

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="trust" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1100px] mx-auto px-8 py-6">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <ShieldCheck size={13} className="text-[#16A34A]" />
                  Security posture & AI transparency (PRD §10.14, SRS §14)
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight">
                  Trust Center
                </h1>
              </div>
            </div>
            <p className="text-[13px] text-[#596374] mb-6 max-w-[720px]">
              How Project Orion keeps your data safe and makes every AI decision
              auditable, explainable, and human-governed. Live status below is
              computed from this workspace's real configuration.
            </p>

            {/* Live security status */}
            <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)] mb-6">
              <div className="flex items-center justify-between mb-4">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-[#111827]">
                  <Activity size={14} className="text-[#16A34A]" /> Live posture
                </p>
                <div className="flex items-center gap-2">
                  {failed ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-[#DC2626] bg-[#FEF2F2] rounded-full px-3 py-1">
                      <AlertTriangle size={11} /> Status unavailable
                    </span>
                  ) : h?.needsAttention ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-[#DC2626] bg-[#FEF2F2] rounded-full px-3 py-1">
                      <AlertTriangle size={11} /> Needs attention
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-[#16A34A] bg-[#F0FDF4] rounded-full px-3 py-1">
                      <CheckCircle2 size={11} /> All systems nominal
                    </span>
                  )}
                </div>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-10 text-[#9CA3AF] gap-2">
                  <Loader2 size={16} className="animate-spin" /> Computing live posture…
                </div>
              ) : failed ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <AlertTriangle size={20} className="text-[#DC2626] mb-2" />
                  <p className="text-[13px] font-medium text-[#111827]">Live status could not be loaded</p>
                  <p className="text-[12px] text-[#9CA3AF] mt-1 max-w-[420px]">
                    Orion couldn't reach the API. No posture data is available right now —
                    this page is never showing nominal status on incomplete data.
                  </p>
                  <button
                    onClick={() => {
                      health.refetch();
                      usage.refetch();
                    }}
                    className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors mt-4"
                  >
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: "Integration connections", value: String(h?.totalConnections ?? 0), icon: RefreshCw, color: "#3B82F6", bg: "#EFF6FF" },
                    { label: "CRM sync runs", value: String(h?.totalSyncs ?? 0), icon: GitMerge, color: "#8B5CF6", bg: "#FAF5FF" },
                    { label: "Open field conflicts", value: String(h?.openConflicts ?? 0), icon: AlertTriangle, color: (h?.openConflicts ?? 0) > 0 ? "#DC2626" : "#16A34A", bg: (h?.openConflicts ?? 0) > 0 ? "#FEF2F2" : "#F0FDF4" },
                    { label: "Last CRM sync", value: h?.lastSync ? timeAgo(h.lastSync.createdAt) : "Never", icon: Activity, color: "#16A34A", bg: "#F0FDF4" },
                  ].map(({ label, value, icon: Icon, color, bg }) => (
                    <div key={label} className="border border-[#E5E7EB] rounded-[12px] px-4 py-3.5 bg-[#F9FAFB]">
                      <div className="flex items-center gap-2.5 mb-2">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
                          <Icon size={13} style={{ color }} />
                        </div>
                        <p className="text-[11px] text-[#596374] font-medium">{label}</p>
                      </div>
                      <p className="text-[18px] font-semibold text-[#111827] leading-tight">{value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI transparency */}
            <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)] mb-6">
              <p className="flex items-center gap-2 text-[13px] font-semibold text-[#111827] mb-4">
                <Bot size={14} className="text-[#7C3AED]" /> AI transparency
              </p>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: "Research sessions", value: String(u?.ai.researchSessions ?? "—"), sub: "all traceable to evidence" },
                  { label: "Agent tasks executed", value: String(u?.ai.agentTasks ?? "—"), sub: "visible in Agent Fleet" },
                  { label: "Audit events recorded", value: String(u?.audit.totalEvents ?? "—"), sub: "immutable trail" },
                ].map(({ label, value, sub }) => (
                  <div key={label} className="border border-[#E5E7EB] rounded-[12px] px-4 py-3.5">
                    <p className="text-[11px] text-[#596374] font-medium mb-1">{label}</p>
                    <p className="text-[20px] font-semibold text-[#111827] leading-tight">{value}</p>
                    <p className="text-[11px] text-[#9CA3AF] mt-0.5">{sub}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Commitments */}
            <div className="grid grid-cols-2 gap-4">
              {COMMITMENTS.map((c) => {
                const Icon = c.icon;
                return (
                  <div key={c.title} className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-3" style={{ backgroundColor: c.bg }}>
                      <Icon size={15} style={{ color: c.color }} />
                    </div>
                    <p className="text-[13px] font-semibold text-[#111827] mb-1.5">{c.title}</p>
                    <p className="text-[12px] text-[#596374] leading-relaxed">{c.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
