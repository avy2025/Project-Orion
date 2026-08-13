import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ShieldCheck,
  Users,
  UserCog,
  LayoutGrid,
  Settings,
  FileSearch,
  Archive,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Bot,
  GitMerge,
  RefreshCw,
  Shield,
  Save,
  RotateCcw,
  KeyRound,
  Info,
} from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
  isLocked: boolean;
  archivedAt: string | null;
  lastActiveAt: string | null;
  teamCount: number;
}

interface AdminTeamRow {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  members: AdminUserRow[];
}

interface OrgSettings {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  logoUrl: string | null;
  maxUsers: number;
  ssoEnabled: boolean;
  aiConfig: {
    enabledAgents: string[];
    autoSendPolicy: "manual" | "low_risk_auto" | "full_auto";
    autoApproveKnowledgeCategories: string[];
  } | null;
}

interface UsageOverview {
  users: { total: number; active30d: number; roles: Record<string, number> };
  ai: {
    researchSessions: number;
    agentTasks: number;
    estimatedCostUsd: number | null;
  };
  integrations: {
    totalSyncs: number;
    totalConflicts: number;
    openConflicts: number;
  };
  notifications: { unread: number };
  audit: { totalEvents: number };
}

interface AuditLogRow {
  id: string;
  actorId: string;
  actorType: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string | null;
  details: Record<string, unknown> | null;
  previousState: Record<string, unknown> | null;
  createdAt: string;
}

interface AuditLogsResponse {
  data: AuditLogRow[];
  pagination: { total: number; limit: number; offset: number; hasMore: boolean };
}

interface BlueprintRow {
  id: string;
  name: string;
  description: string | null;
  createdBy: string | null;
  deployedAt: string | null;
  createdAt: string;
}

const ROLE_LABEL: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  sales_manager: "Sales Manager",
  marketing_manager: "Marketing Manager",
  revops: "RevOps",
  csm: "CSM",
  compliance_officer: "Compliance Officer",
  ae: "Account Executive",
  sdr: "SDR",
  bdr: "BDR",
  research_analyst: "Research Analyst",
  viewer: "Viewer",
};

const ALL_ROLES = [
  "admin",
  "sales_manager",
  "marketing_manager",
  "revops",
  "csm",
  "compliance_officer",
  "ae",
  "sdr",
  "bdr",
  "research_analyst",
  "viewer",
];

const ACTION_STYLE: Record<string, { color: string; bg: string }> = {
  create: { color: "#16A34A", bg: "#F0FDF4" },
  update: { color: "#3B82F6", bg: "#EFF6FF" },
  approve: { color: "#16A34A", bg: "#F0FDF4" },
  reject: { color: "#EF4444", bg: "#FEF2F2" },
  archive: { color: "#9CA3AF", bg: "#F3F4F6" },
  sync: { color: "#8B5CF6", bg: "#FAF5FF" },
  permission_change: { color: "#DC2626", bg: "#FEF2F2" },
  config_change: { color: "#D97706", bg: "#FFFBEB" },
};

const AUTO_SEND_LABEL: Record<string, string> = {
  manual: "Manual — every message needs human approval",
  low_risk_auto: "Low-risk auto — auto-send high-confidence drafts",
  full_auto: "Full auto — AI sends drafts without approval",
};

type Tab = "overview" | "users" | "teams" | "settings" | "audit" | "blueprints";

function timeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export default function Admin() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("overview");
  const [bpName, setBpName] = useState("");
  const [bpDesc, setBpDesc] = useState("");
  const [settingsForm, setSettingsForm] = useState<OrgSettings | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const overview = useQuery<{ data: UsageOverview }>({
    queryKey: ["/api/admin/overview"],
    enabled: tab === "overview",
  });
  const usersQ = useQuery<{ data: AdminUserRow[] }>({
    queryKey: ["/api/admin/users"],
    enabled: tab === "users",
  });
  const teamsQ = useQuery<{ data: AdminTeamRow[] }>({
    queryKey: ["/api/admin/teams"],
    enabled: tab === "teams",
  });
  const settingsQ = useQuery<{ data: OrgSettings }>({
    queryKey: ["/api/admin/settings"],
    enabled: tab === "settings",
  });
  const auditQ = useQuery<AuditLogsResponse>({
    queryKey: ["/api/admin/audit-logs", { limit: 100 }],
    enabled: tab === "audit",
  });
  const blueprintsQ = useQuery<{ data: BlueprintRow[] }>({
    queryKey: ["/api/admin/blueprints"],
    enabled: tab === "blueprints",
  });

  // Lazy-initialize the settings form when it arrives.
  useEffect(() => {
    if (settingsQ.data && !settingsForm) {
      setSettingsForm(settingsQ.data.data as OrgSettings);
    }
  }, [settingsQ.data, settingsForm]);

  const roleMutation = useMutation({
    mutationFn: async ({
      userId,
      role,
    }: {
      userId: string;
      role: string;
    }) => {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? `Failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] }),
  });

  const saveSettings = useMutation({
    mutationFn: async (body: Partial<OrgSettings>) => {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? `Failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2500);
    },
  });

  const saveBlueprint = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/blueprints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: bpName || `Blueprint ${new Date().toLocaleDateString()}`,
          description: bpDesc || null,
        }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? `Failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      setBpName("");
      setBpDesc("");
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blueprints"] });
    },
  });

  const deployBlueprint = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/blueprints/${id}/deploy`, {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const b = await res.json().catch(() => null);
        throw new Error(b?.error?.message ?? `Failed (${res.status})`);
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blueprints"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings"] });
    },
  });

  const users = (usersQ.data?.data as AdminUserRow[] | undefined) ?? [];
  const teams = (teamsQ.data?.data as AdminTeamRow[] | undefined) ?? [];
  const settings = settingsForm;
  const ov = overview.data?.data as UsageOverview | undefined;
  const auditResp = auditQ.data as AuditLogsResponse | undefined;
  const blueprints = (blueprintsQ.data?.data as BlueprintRow[] | undefined) ?? [];

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="admin" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-[1100px] mx-auto px-8 py-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <ShieldCheck size={13} className="text-[#7C3AED]" />
                  Administration & Organization Management (FR-ADM)
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight">
                  Admin Center
                </h1>
              </div>
              {savedFlash && (
                <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#16A34A] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
                  <CheckCircle2 size={13} /> Settings saved
                </span>
              )}
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-[#E5E7EB] mb-5">
              {[
                { id: "overview", label: "Overview", icon: LayoutGrid },
                { id: "users", label: "Users & Roles", icon: Users },
                { id: "teams", label: "Teams", icon: UserCog },
                { id: "settings", label: "Settings & AI", icon: Settings },
                { id: "audit", label: "Audit Log", icon: FileSearch },
                { id: "blueprints", label: "Blueprints", icon: Archive },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id as Tab)}
                    className={`flex items-center gap-1.5 text-[13px] font-medium px-3 py-2.5 border-b-2 -mb-px transition-colors ${
                      active
                        ? "border-[#111827] text-[#111827]"
                        : "border-transparent text-[#9CA3AF] hover:text-[#374151]"
                    }`}
                  >
                    <Icon size={13} /> {t.label}
                  </button>
                );
              })}
            </div>

            {/* ── Overview ── */}
            {tab === "overview" && (
              <div className="space-y-4">
                {!ov ? (
                  overview.isError ? (
                    <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-14 flex flex-col items-center gap-3">
                      <AlertTriangle size={26} className="text-[#EF4444]" />
                      <p className="text-[13px] font-medium text-[#111827]">Usage overview could not be loaded</p>
                      <p className="text-[12px] text-[#9CA3AF]">Orion couldn't reach the API.</p>
                      <button
                        onClick={() => overview.refetch()}
                        className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                      >
                        <RefreshCw size={12} /> Retry
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center py-16 text-[#9CA3AF] gap-2">
                      <Loader2 size={16} className="animate-spin" /> Loading usage…
                    </div>
                  )
                ) : (
                  <>
                    <div className="grid grid-cols-4 gap-4">
                      {[
                        { label: "Total Users", value: String(ov.users.total), icon: Users, color: "#3B82F6", bg: "#EFF6FF" },
                        { label: "Research Sessions", value: String(ov.ai.researchSessions), icon: Bot, color: "#8B5CF6", bg: "#FAF5FF" },
                        { label: "Agent Tasks", value: String(ov.ai.agentTasks), icon: RefreshCw, color: "#16A34A", bg: "#F0FDF4" },
                        { label: "Audit Events", value: String(ov.audit.totalEvents), icon: Shield, color: "#D97706", bg: "#FFFBEB" },
                      ].map(({ label, value, icon: Icon, color, bg }) => (
                        <div key={label} className="bg-white border border-[#E5E7EB] rounded-[12px] px-4 py-3.5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                          <div className="flex items-center gap-2.5 mb-2">
                            <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
                              <Icon size={13} style={{ color }} />
                            </div>
                            <p className="text-[11px] text-[#596374] font-medium">{label}</p>
                          </div>
                          <p className="text-[20px] font-semibold text-[#111827] leading-tight">{value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                      <p className="text-[13px] font-semibold text-[#111827] mb-4">Role distribution</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(ov.users.roles).map(([role, n]) => (
                          <span key={role} className="text-[12px] font-medium rounded-full px-3 py-1.5 bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
                            {ROLE_LABEL[role] ?? role} · {n}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      {[
                        { label: "Integration syncs", value: String(ov.integrations.totalSyncs), icon: RefreshCw, color: "#3B82F6", bg: "#EFF6FF" },
                        { label: "Open conflicts", value: String(ov.integrations.openConflicts), icon: GitMerge, color: ov.integrations.openConflicts > 0 ? "#DC2626" : "#16A34A", bg: ov.integrations.openConflicts > 0 ? "#FEF2F2" : "#F0FDF4" },
                        { label: "Unread notifications", value: String(ov.notifications.unread), icon: Clock, color: "#8B5CF6", bg: "#FAF5FF" },
                      ].map(({ label, value, icon: Icon, color, bg }) => (
                        <div key={label} className="bg-white border border-[#E5E7EB] rounded-[12px] px-4 py-3.5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                          <div className="flex items-center gap-2.5 mb-2">
                            <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: bg }}>
                              <Icon size={13} style={{ color }} />
                            </div>
                            <p className="text-[11px] text-[#596374] font-medium">{label}</p>
                          </div>
                          <p className="text-[20px] font-semibold text-[#111827] leading-tight">{value}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── Users & Roles ── */}
            {tab === "users" && (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#F3F4F6]">
                  <p className="text-[13px] font-semibold text-[#111827]">Team members</p>
                  <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                    Role changes are permission-critical and appear in the audit log.
                  </p>
                </div>
                <div className="divide-y divide-[#F3F4F6]">
                  {users.map((u) => (
                    <div key={u.id} className="flex items-center justify-between px-5 py-3.5 gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#1E2235] text-white flex items-center justify-center text-[13px] font-semibold shrink-0">
                          {u.displayName.split(" ").map((p) => p[0]).join("").slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#111827] truncate">{u.displayName}</p>
                          <p className="text-[12px] text-[#9CA3AF] truncate">{u.email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-[11px] text-[#9CA3AF] hidden lg:block">
                          Last active: {timeAgo(u.lastActiveAt)} · {u.teamCount} teams
                        </span>
                        <select
                          value={u.role}
                          onChange={(e) => {
                            if (confirm(`Change ${u.displayName}'s role to ${ROLE_LABEL[e.target.value] ?? e.target.value}?`)) {
                              roleMutation.mutate({ userId: u.id, role: e.target.value });
                            }
                          }}
                          className="text-[12px] font-medium rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30"
                        >
                          {ALL_ROLES.map((r) => (
                            <option key={r} value={r}>{ROLE_LABEL[r] ?? r}</option>
                          ))}
                        </select>
                        {u.isLocked && (
                          <span className="flex items-center gap-1 text-[10px] font-medium text-[#DC2626] bg-[#FEF2F2] rounded-full px-2 py-0.5">
                            <KeyRound size={10} /> Locked
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {usersQ.isLoading && (
                    <p className="text-[12px] text-[#9CA3AF] py-10 text-center">Loading users…</p>
                  )}
                  {usersQ.isError && (
                    <div className="flex flex-col items-center gap-2 py-10 text-center">
                      <AlertTriangle size={20} className="text-[#EF4444]" />
                      <p className="text-[12px] font-medium text-[#111827]">Team members could not be loaded</p>
                      <button
                        onClick={() => usersQ.refetch()}
                        className="flex items-center gap-1.5 text-[11px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                      >
                        <RefreshCw size={11} /> Retry
                      </button>
                    </div>
                  )}
                  {!usersQ.isLoading && !usersQ.isError && users.length === 0 && (
                    <p className="text-[12px] text-[#9CA3AF] py-10 text-center">No team members yet.</p>
                  )}
                </div>
              </div>
            )}

            {/* ── Teams ── */}
            {tab === "teams" && (
              <div className="space-y-4">
                {teamsQ.isLoading && (
                  <div className="flex items-center justify-center py-14 text-[#9CA3AF] gap-2">
                    <Loader2 size={16} className="animate-spin" /> Loading teams…
                  </div>
                )}
                {teamsQ.isError && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-12 flex flex-col items-center gap-3">
                    <AlertTriangle size={26} className="text-[#EF4444]" />
                    <p className="text-[13px] font-medium text-[#111827]">Teams could not be loaded</p>
                    <button
                      onClick={() => teamsQ.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <RefreshCw size={12} /> Retry
                    </button>
                  </div>
                )}
                {!teamsQ.isLoading && !teamsQ.isError && teams.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-12 flex flex-col items-center gap-3">
                    <UserCog size={26} className="text-[#D1D5DB]" />
                    <p className="text-[13px] text-[#9CA3AF]">No teams yet</p>
                  </div>
                )}
                {teams.map((t) => (
                  <div key={t.id} className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[14px] font-semibold text-[#111827]">{t.name}</p>
                      <span className="text-[11px] text-[#9CA3AF]">{t.memberCount} members</span>
                    </div>
                    {t.description && <p className="text-[12px] text-[#9CA3AF] mb-3">{t.description}</p>}
                    <div className="flex flex-wrap gap-2">
                      {t.members.map((m) => (
                        <span key={m.id} className="flex items-center gap-1.5 text-[12px] font-medium rounded-full px-3 py-1 bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
                          {m.displayName} · {ROLE_LABEL[m.role] ?? m.role}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ── Settings & AI ── */}
            {tab === "settings" && settingsQ.isLoading && (
              <div className="flex items-center justify-center py-16 text-[#9CA3AF] gap-2">
                <Loader2 size={16} className="animate-spin" /> Loading settings…
              </div>
            )}
            {tab === "settings" && settingsQ.isError && (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-14 flex flex-col items-center gap-3">
                <AlertTriangle size={26} className="text-[#EF4444]" />
                <p className="text-[13px] font-medium text-[#111827]">Settings could not be loaded</p>
                <button
                  onClick={() => settingsQ.refetch()}
                  className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                >
                  <RefreshCw size={12} /> Retry
                </button>
              </div>
            )}
            {tab === "settings" && settings && !settingsQ.isError && (
              <div className="space-y-4">
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                  <p className="text-[13px] font-semibold text-[#111827] mb-4">Organization</p>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[12px] font-medium text-[#596374] block mb-1">Organization name</label>
                      <input
                        value={settings.name}
                        onChange={(e) => setSettingsForm({ ...settings, name: e.target.value })}
                        className="w-full text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30"
                      />
                    </div>
                    <div>
                      <label className="text-[12px] font-medium text-[#596374] block mb-1">Max users</label>
                      <input
                        type="number"
                        value={settings.maxUsers}
                        onChange={(e) => setSettingsForm({ ...settings, maxUsers: Number(e.target.value) })}
                        className="w-full text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30"
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      <p className="text-[13px] font-medium text-[#111827]">Single sign-on (SSO)</p>
                      <p className="text-[12px] text-[#9CA3AF]">SAML / OIDC federation (SRS §13.4)</p>
                    </div>
                    <span className={`text-[10px] font-medium rounded-full px-2.5 py-1 ${settings.ssoEnabled ? "bg-[#F0FDF4] text-[#16A34A]" : "bg-[#F3F4F6] text-[#9CA3AF]"}`}>
                      {settings.ssoEnabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                </div>

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                  <div className="flex items-center gap-2 mb-1">
                    <Bot size={14} className="text-[#7C3AED]" />
                    <p className="text-[13px] font-semibold text-[#111827]">AI automation policy (FR-ADM-03)</p>
                  </div>
                  <p className="text-[12px] text-[#9CA3AF] mb-4">
                    Controls how much autonomy Orion's agents have for outreach and knowledge approval.
                  </p>

                  <label className="text-[12px] font-medium text-[#596374] block mb-1">Outreach send policy</label>
                  <div className="space-y-2 mb-4">
                    {(["manual", "low_risk_auto", "full_auto"] as const).map((p) => (
                      <label key={p} className="flex items-start gap-2.5 p-3 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFAFA] cursor-pointer">
                        <input
                          type="radio"
                          name="autoSend"
                          checked={(settings.aiConfig?.autoSendPolicy ?? "manual") === p}
                          onChange={() =>
                            setSettingsForm({
                              ...settings,
                              aiConfig: {
                                enabledAgents: settings.aiConfig?.enabledAgents ?? [],
                                autoSendPolicy: p,
                                autoApproveKnowledgeCategories: settings.aiConfig?.autoApproveKnowledgeCategories ?? [],
                              },
                            })
                          }
                          className="mt-0.5"
                        />
                        <div>
                          <p className="text-[13px] font-medium text-[#111827]">{AUTO_SEND_LABEL[p]}</p>
                          <p className="text-[12px] text-[#9CA3AF]">
                            {p === "manual" && "Every AI draft waits in pending_approval for a human reviewer."}
                            {p === "low_risk_auto" && "Drafts with ≥80% model confidence auto-send; the rest wait for approval."}
                            {p === "full_auto" && "All drafts send automatically. Low friction, higher risk."}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>

                  <label className="text-[12px] font-medium text-[#596374] block mb-1">Auto-approve knowledge categories</label>
                  <input
                    value={settings.aiConfig?.autoApproveKnowledgeCategories.join(", ") ?? ""}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settings,
                        aiConfig: {
                          enabledAgents: settings.aiConfig?.enabledAgents ?? [],
                          autoSendPolicy: settings.aiConfig?.autoSendPolicy ?? "manual",
                          autoApproveKnowledgeCategories: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                        },
                      })
                    }
                    placeholder="tech_stack, employee_count"
                    className="w-full text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30"
                  />
                  <p className="text-[11px] text-[#9CA3AF] mt-1">Comma-separated fact categories that skip human review.</p>

                  <div className="mt-5 flex justify-end">
                    <button
                      onClick={() => saveSettings.mutate({
                        name: settings.name,
                        maxUsers: settings.maxUsers,
                        aiConfig: settings.aiConfig ?? undefined,
                      })}
                      disabled={saveSettings.isPending}
                      className="flex items-center gap-1.5 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors disabled:opacity-60"
                    >
                      {saveSettings.isPending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save settings
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── Audit Log ── */}
            {tab === "audit" && (
              <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between">
                  <div>
                    <p className="text-[13px] font-semibold text-[#111827]">Tamper-evident activity trail</p>
                    <p className="text-[12px] text-[#9CA3AF] mt-0.5">Immutable audit records (FR-SEC-03) · audit-critical actions abort if the write fails</p>
                  </div>
                  <span className="text-[11px] text-[#9CA3AF]">
                    {auditResp ? `${auditResp.pagination.total} events` : ""}
                  </span>
                </div>
                <div className="divide-y divide-[#F3F4F6] max-h-[520px] overflow-y-auto">
                  {auditQ.isLoading && (
                    <div className="flex items-center justify-center gap-2 py-10 text-[#9CA3AF]">
                      <Loader2 size={14} className="animate-spin" /> Loading audit trail…
                    </div>
                  )}
                  {auditResp?.data.map((a) => {
                    const st = ACTION_STYLE[a.action] ?? { color: "#6B7280", bg: "#F3F4F6" };
                    return (
                      <div key={a.id} className="px-5 py-3 flex items-start gap-3">
                        <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: st.color }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] text-[#111827]">{a.summary ?? `${a.action} ${a.resourceType}`}</p>
                          <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                            {a.resourceType} · {a.resourceId} · actor {a.actorId} ({a.actorType})
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-medium rounded-full px-2 py-0.5" style={{ color: st.color, backgroundColor: st.bg }}>
                            {a.action}
                          </span>
                          <span className="text-[11px] text-[#9CA3AF]">{timeAgo(a.createdAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                  {auditQ.isError && (
                    <div className="flex flex-col items-center gap-2 py-10 text-center">
                      <AlertTriangle size={20} className="text-[#EF4444]" />
                      <p className="text-[12px] font-medium text-[#111827]">Audit log could not be loaded</p>
                      <button
                        onClick={() => auditQ.refetch()}
                        className="flex items-center gap-1.5 text-[11px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                      >
                        <RefreshCw size={11} /> Retry
                      </button>
                    </div>
                  )}
                  {!auditQ.isError && auditResp && auditResp.data.length === 0 && (
                    <p className="text-[12px] text-[#9CA3AF] py-10 text-center">No audit events yet.</p>
                  )}
                </div>
              </div>
            )}

            {/* ── Blueprints ── */}
            {tab === "blueprints" && (
              <div className="space-y-4">
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                  <p className="text-[13px] font-semibold text-[#111827] mb-1">Save a configuration snapshot</p>
                  <p className="text-[12px] text-[#9CA3AF] mb-4">
                    Snapshots org settings + AI policy so you can roll back or replicate configuration (FR-ADM-04).
                  </p>
                  <div className="flex gap-3">
                    <input
                      value={bpName}
                      onChange={(e) => setBpName(e.target.value)}
                      placeholder="Blueprint name (e.g. Q3 Enterprise default)"
                      className="flex-1 text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30"
                    />
                    <input
                      value={bpDesc}
                      onChange={(e) => setBpDesc(e.target.value)}
                      placeholder="Description (optional)"
                      className="flex-1 text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#7C3AED]/30"
                    />
                    <button
                      onClick={() => saveBlueprint.mutate()}
                      disabled={saveBlueprint.isPending}
                      className="flex items-center gap-1.5 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors disabled:opacity-60 shrink-0"
                    >
                      {saveBlueprint.isPending ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save blueprint
                    </button>
                  </div>
                </div>

                {blueprintsQ.isLoading && (
                  <div className="flex items-center justify-center py-12 text-[#9CA3AF] gap-2">
                    <Loader2 size={16} className="animate-spin" /> Loading blueprints…
                  </div>
                )}
                {blueprintsQ.isError && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-12 flex flex-col items-center gap-3">
                    <AlertTriangle size={26} className="text-[#EF4444]" />
                    <p className="text-[13px] font-medium text-[#111827]">Blueprints could not be loaded</p>
                    <button
                      onClick={() => blueprintsQ.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <RefreshCw size={12} /> Retry
                    </button>
                  </div>
                )}
                {!blueprintsQ.isLoading && !blueprintsQ.isError && blueprints.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-12 flex flex-col items-center gap-3">
                    <Archive size={26} className="text-[#D1D5DB]" />
                    <p className="text-[13px] text-[#9CA3AF]">No blueprints saved yet</p>
                  </div>
                )}

                {blueprints.map((bp) => (
                  <div key={bp.id} className="bg-white border border-[#E5E7EB] rounded-[12px] p-5 shadow-[0px_2px_4px_rgba(0,0,0,0.02)] flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#111827]">{bp.name}</p>
                      {bp.description && <p className="text-[12px] text-[#9CA3AF] mt-0.5">{bp.description}</p>}
                      <p className="text-[11px] text-[#9CA3AF] mt-1">
                        Saved {timeAgo(bp.createdAt)}
                        {bp.deployedAt ? ` · last deployed ${timeAgo(bp.deployedAt)}` : " · never deployed"}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        if (confirm(`Deploy "${bp.name}"? This restores its saved org settings and AI policy.`)) {
                          deployBlueprint.mutate(bp.id);
                        }
                      }}
                      disabled={deployBlueprint.isPending}
                      className="flex items-center gap-1.5 text-[12px] font-medium rounded-lg px-3 py-2 bg-[#111827] text-white hover:bg-[#1F2937] transition-colors disabled:opacity-60 shrink-0"
                    >
                      {deployBlueprint.isPending ? <Loader2 size={12} className="animate-spin" /> : <RotateCcw size={12} />} Deploy
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
