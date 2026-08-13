import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ChevronRight,
  RefreshCw,
  Plus,
  Link2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  GitMerge,
  Clock,
  Plug,
  ExternalLink,
  ShieldCheck,
  Layers,
  ArrowUpRight,
  X,
} from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

type ConnStatus = "pending" | "connected" | "error" | "disabled";

interface IntegrationConnection {
  id: string;
  provider: string;
  name: string;
  accountEmail: string | null;
  status: ConnStatus;
  authType: "oauth2" | "mock";
  hubUrl: string | null;
  syncMode: "manual" | "scheduled";
  syncDirection: "inbound" | "outbound" | "bidirectional";
  syncIntervalMinutes: number;
  conflictPolicy: "review" | "crm_wins" | "orion_wins";
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastError: string | null;
  createdAt: string;
}

interface IntegrationSync {
  id: string;
  connectionId: string;
  mode: string;
  status: string;
  message: string | null;
  recordsRead: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsSkipped: number;
  conflictsDetected: number;
  errors: string[];
  createdAt: string;
}

interface FieldConflict {
  id: string;
  connectionId: string;
  connectionName: string;
  recordType: "company" | "contact";
  recordId: string | null;
  recordName: string;
  field: string;
  fieldLabel: string | null;
  orionValue: string | null;
  crmValue: string | null;
  status: "open" | "resolved" | "dismissed";
  resolution: string | null;
  resolvedValue: string | null;
  notes: string | null;
  createdAt: string;
}

interface Health {
  connections: Record<string, number>;
  totalConnections: number;
  totalSyncs: number;
  syncsByStatus: Record<string, number>;
  openConflicts: number;
  lastSync: IntegrationSync | null;
  needsAttention: boolean;
  oauthConfigured: boolean;
}

const STATUS_STYLE: Record<ConnStatus, { label: string; color: string; bg: string }> = {
  connected: { label: "Connected", color: "#16A34A", bg: "#F0FDF4" },
  pending:   { label: "Pending",   color: "#F59E0B", bg: "#FFFBEB" },
  error:     { label: "Error",     color: "#EF4444", bg: "#FEF2F2" },
  disabled:  { label: "Disabled",  color: "#9CA3AF", bg: "#F3F4F6" },
};

const POLICY_LABEL: Record<string, string> = {
  review: "Review conflicts manually",
  crm_wins: "CRM overwrites Orion",
  orion_wins: "Orion is source of truth",
};

function timeAgo(iso: string | null): string {
  if (!iso) return "Never";
  const t = new Date(iso).getTime();
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

type Tab = "connections" | "conflicts";

export default function Integrations() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("connections");
  const [expandedSyncs, setExpandedSyncs] = useState<Set<string>>(new Set());
  const [resolveTarget, setResolveTarget] = useState<FieldConflict | null>(null);
  const [resolvePick, setResolvePick] = useState<"orion" | "crm" | "custom">("orion");
  const [resolveValue, setResolveValue] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // ── Data ──
  const connsQ = useQuery<{ data: IntegrationConnection[]; health: Health }>({
    queryKey: ["/api/integrations"],
  });
  const conflictsQ = useQuery<{ data: FieldConflict[] }>({
    queryKey: ["/api/integrations/conflicts", ""],
  });

  // ── OAuth ticket flow: /settings/integrations/callback?code=… ──
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (code) {
      oauthExchange.mutate({ code });
      history.replaceState({}, "", "/settings/integrations");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const oauthExchange = useMutation({
    mutationFn: async ({ code }: { code: string }) => {
      const res = await fetch("/api/integrations/hubspot/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ code, name: "HubSpot — production portal" }),
      });
      if (!res.ok) throw new Error((await res.text()) || "OAuth failed");
      return res.json();
    },
    onSuccess: () => {
      setNotice("HubSpot OAuth connected successfully.");
      queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
    },
    onError: (e) => setNotice(`OAuth failed: ${e.message}`),
  });

  // ── Actions ──
  const connectMock = useMutation({
    mutationFn: async (name: string) => {
      const res = await fetch("/api/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name, authType: "mock", syncMode: "manual", conflictPolicy: "review" }),
      });
      if (!res.ok) throw new Error((await res.text()) || "Connect failed");
      return res.json();
    },
    onSuccess: () => {
      setNotice("Sandbox CRM connected. Run a sync to import changed records.");
      queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
    },
    onError: (e) => setNotice(`Connect failed: ${e.message}`),
  });

  const oauthStart = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/integrations/hubspot/auth-start", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "OAuth start failed");
      }
      return res.json();
    },
    onSuccess: (json) => {
      window.location.href = json.data.url;
    },
    onError: (e) => setNotice(e.message),
  });

  const runSync = useMutation({
    mutationFn: async (connId: string) => {
      const res = await fetch(`/api/integrations/${connId}/sync`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error((await res.text()) || "Sync failed");
      return res.json();
    },
    onSuccess: () => {
      setNotice("Sync complete. See the run log below.");
      queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/integrations/conflicts"] });
    },
    onError: (e) => setNotice(`Sync failed: ${e.message}`),
  });

  const deleteConn = useMutation({
    mutationFn: async (connId: string) => {
      const res = await fetch(`/api/integrations/${connId}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error((await res.text()) || "Delete failed");
    },
    onSuccess: () => {
      setNotice("Connection archived.");
      queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
    },
  });

  const resolveMut = useMutation({
    mutationFn: async (input: { id: string; resolution: string; value?: string; notes?: string }) => {
      const res = await fetch(`/api/integrations/conflicts/${input.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ resolution: input.resolution, value: input.value ?? null, notes: input.notes ?? null }),
      });
      if (!res.ok) throw new Error((await res.text()) || "Resolve failed");
    },
    onSuccess: () => {
      setNotice(`Conflict resolved (${resolvePick}).`);
      setResolveTarget(null);
      queryClient.invalidateQueries({ queryKey: ["/api/integrations/conflicts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/integrations"] });
    },
    onError: (e) => setNotice(`Resolve failed: ${e.message}`),
  });

  const dismissMut = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/integrations/conflicts/${id}/dismiss`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({}),
      });
      if (!res.ok) throw new Error((await res.text()) || "Dismiss failed");
    },
    onSuccess: () => {
      setNotice("Conflict dismissed.");
      queryClient.invalidateQueries({ queryKey: ["/api/integrations/conflicts"] });
    },
  });

  async function loadSyncs(connId: string) {
    const has = expandedSyncs.has(connId);
    const next = new Set(expandedSyncs);
    if (has) {
      next.delete(connId);
      setExpandedSyncs(next);
      return;
    }
    next.add(connId);
    setExpandedSyncs(next);
    if (!queryClient.getQueryData([`/api/integrations/${connId}/syncs`])) {
      await queryClient.fetchQuery({ queryKey: [`/api/integrations/${connId}/syncs`] });
    }
  }

  const conns = connsQ.data?.data ?? [];
  const health = connsQ.data?.health;
  const conflicts = conflictsQ.data?.data ?? [];
  const openConflicts = conflicts.filter((c) => c.status === "open");

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="integrations" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Settings</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">Integrations</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight">
                  Integrations
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  CRM synchronization and the field-level conflict resolution center (UC-03)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => oauthStart.mutate()}
                  disabled={oauthStart.isPending}
                  className="flex items-center gap-2 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white hover:bg-[#F9FAFB] transition-colors disabled:opacity-60"
                >
                  {oauthStart.isPending ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />} Connect HubSpot OAuth
                </button>
                <button
                  onClick={() => connectMock.mutate(`HubSpot Sandbox ${conns.filter((c) => c.authType === "mock").length + 1}`)}
                  disabled={connectMock.isPending}
                  className="flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors disabled:opacity-60"
                >
                  {connectMock.isPending ? <Loader2 size={14} className="animate-spin" /> : <Plug size={14} />} Connect Mock CRM
                </button>
              </div>
            </div>

            {notice && (
              <div className="flex items-center justify-between bg-[#FFF7ED] border border-[#FDBA74] text-[#9A3412] text-[12px] rounded-lg px-3 py-2.5">
                <span>{notice}</span>
                <button onClick={() => setNotice(null)} className="text-[#9A3412] hover:opacity-70"><X size={12} /></button>
              </div>
            )}

            {/* ── Tabs ── */}
            <div className="flex items-center gap-1 border-b border-[#E5E7EB]">
              {([
                { key: "connections", label: `Connections (${conns.length})`, icon: Plug },
                { key: "conflicts", label: `Conflict Center (${openConflicts.length})`, icon: GitMerge },
              ] as const).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 text-[13px] font-medium px-3 py-2.5 border-b-2 -mb-px transition-colors ${
                    tab === key
                      ? "border-[#111827] text-[#111827]"
                      : "border-transparent text-[#9CA3AF] hover:text-[#374151]"
                  }`}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>

            {tab === "connections" ? (
              <div className="space-y-5">
                {/* ── Health strip ── */}
                {health && (
                  <div className="grid grid-cols-4 gap-4">
                    {[
                      { label: "Total Connections", value: String(health.totalConnections), icon: Link2, color: "#3B82F6", bg: "#EFF6FF" },
                      { label: "Sync Runs", value: String(health.totalSyncs), icon: RefreshCw, color: "#8B5CF6", bg: "#FAF5FF" },
                      { label: "Open Conflicts", value: String(health.openConflicts), icon: GitMerge, color: "#DC2626", bg: "#FEF2F2" },
                      { label: "Last Sync", value: health.lastSync ? timeAgo(health.lastSync.createdAt) : "Never", icon: Clock, color: "#16A34A", bg: "#F0FDF4" },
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
                )}

                {/* ── Connection cards ── */}
                {connsQ.isLoading && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <Loader2 size={30} className="text-[#D1D5DB] animate-spin" />
                    <p className="text-[14px] text-[#9CA3AF]">Loading connections…</p>
                  </div>
                )}

                {connsQ.isError && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <AlertTriangle size={30} className="text-[#EF4444]" />
                    <p className="text-[14px] font-medium text-[#111827]">Connections could not be loaded</p>
                    <p className="text-[12px] text-[#9CA3AF]">Orion couldn't reach the API.</p>
                    <button
                      onClick={() => connsQ.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <RefreshCw size={12} /> Retry
                    </button>
                  </div>
                )}

                {!connsQ.isLoading && !connsQ.isError && conns.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <Plug size={30} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">No connections yet</p>
                    <p className="text-[12px] text-[#D1D5DB]">Connect a HubSpot sandbox (mock) or OAuth to start syncing companies and contacts.</p>
                  </div>
                )}

                {conns.map((conn) => {
                  const st = STATUS_STYLE[conn.status];
                  const syncs = queryClient.getQueryData<{ data: IntegrationSync[] }>([`/api/integrations/${conn.id}/syncs`]);
                  const expanded = expandedSyncs.has(conn.id);
                  return (
                    <div key={conn.id} className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                      <div className="px-5 py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: conn.status === "connected" ? "#F0FDF4" : "#F3F4F6" }}>
                              {conn.status === "connected" ? <CheckCircle2 size={17} className="text-[#16A34A]" /> : <Link2 size={17} className="text-[#9CA3AF]" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-[14px] font-semibold text-[#111827]">{conn.name}</p>
                                {conn.authType === "mock" && (
                                  <span className="text-[10px] font-medium rounded-full px-2 py-0.5 bg-[#F0F9FF] text-[#0EA5E9] border border-[#BAE6FD]">Sandbox</span>
                                )}
                                <span className="text-[10px] font-medium rounded-full px-2 py-0.5" style={{ color: st.color, backgroundColor: st.bg }}>
                                  {st.label}
                                </span>
                              </div>
                              <p className="text-[12px] text-[#9CA3AF] mt-0.5">
                                {conn.provider === "hubspot" ? "HubSpot" : conn.provider} · {conn.syncMode === "scheduled" ? `Scheduled every ${conn.syncIntervalMinutes}m` : "Manual sync"} · {POLICY_LABEL[conn.conflictPolicy]} · {conn.syncDirection}
                              </p>
                              <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                                {conn.accountEmail ?? "sandbox account"} · Last sync: {timeAgo(conn.lastSyncAt)}{conn.lastError ? ` · last error: ${conn.lastError}` : ""}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => runSync.mutate(conn.id)}
                              disabled={runSync.isPending}
                              className="flex items-center gap-1.5 text-[12px] font-medium rounded-lg px-3 py-2 bg-[#111827] text-white hover:bg-[#1F2937] transition-colors disabled:opacity-60"
                            >
                              {runSync.isPending ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />} Sync now
                            </button>
                            <button
                              onClick={() => loadSyncs(conn.id)}
                              className={`flex items-center gap-1.5 text-[12px] font-medium rounded-lg px-3 py-2 transition-colors ${expanded ? "bg-[#F3F4F6] text-[#111827]" : "bg-white text-[#596374] border border-[#E5E7EB] hover:bg-[#F9FAFB]"}`}
                            >
                              <Layers size={12} /> Sync log
                            </button>
                            <button
                              onClick={() => { if (confirm(`Disable and archive "${conn.name}"?`)) deleteConn.mutate(conn.id); }}
                              className="w-8 h-8 flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#EF4444] hover:bg-[#FEF2F2] transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="mt-4 border-t border-[#F3F4F6] pt-3">
                            {!syncs || syncs.data.length === 0 ? (
                              <p className="text-[12px] text-[#9CA3AF] py-2">No sync runs yet — press "Sync now".</p>
                            ) : (
                              <div className="space-y-1.5">
                                {syncs.data.map((s) => (
                                  <div key={s.id} className="flex items-center gap-3 text-[12px] px-2 py-1.5 rounded-lg hover:bg-[#FAFAFA]">
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.status === "success" ? "bg-[#16A34A]" : s.status === "failed" ? "bg-[#EF4444]" : s.status === "partial" ? "bg-[#F59E0B]" : "bg-[#3B82F6]"}`} />
                                    <span className="text-[#596374] font-medium w-16 shrink-0">{s.mode}</span>
                                    <span className="text-[#9CA3AF] flex-1 truncate">{s.message ?? s.status}</span>
                                    <span className="text-[#9CA3AF] font-mono shrink-0">{timeAgo(s.createdAt)}</span>
                                    <span className="text-[#9CA3AF] font-mono shrink-0">
                                      {s.recordsRead}/{s.recordsCreated}/{s.recordsUpdated} {s.conflictsDetected > 0 && `· ${s.conflictsDetected}⚡`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ── Conflict Resolution Center (UC-03 A2) ── */
              <div className="space-y-4">
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF]">
                  <ShieldCheck size={13} className="text-[#16A34A]" />
                  Neither system's value is ever overwritten silently — every conflict awaits an explicit decision.
                </div>

                {conflictsQ.isLoading && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-14 flex flex-col items-center gap-3">
                    <Loader2 size={28} className="text-[#D1D5DB] animate-spin" />
                    <p className="text-[14px] text-[#9CA3AF]">Checking for conflicts…</p>
                  </div>
                )}

                {conflictsQ.isError && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-14 flex flex-col items-center gap-3">
                    <AlertTriangle size={28} className="text-[#EF4444]" />
                    <p className="text-[14px] font-medium text-[#111827]">Conflicts could not be loaded</p>
                    <p className="text-[12px] text-[#9CA3AF]">Orion couldn't reach the API.</p>
                    <button
                      onClick={() => conflictsQ.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <RefreshCw size={12} /> Retry
                    </button>
                  </div>
                )}

                {!conflictsQ.isLoading && !conflictsQ.isError && openConflicts.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-14 flex flex-col items-center gap-3">
                    <GitMerge size={28} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">No open conflicts</p>
                    <p className="text-[12px] text-[#D1D5DB]">Conflicts between Orion and connected CRMs will appear here when both systems hold different values.</p>
                  </div>
                )}

                {openConflicts.map((c) => (
                  <div key={c.id} className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 shadow-[0px_2px_4px_rgba(0,0,0,0.02)]">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[#FEF2F2]">
                          <AlertTriangle size={13} className="text-[#EF4444]" />
                        </div>
                        <div>
                          <p className="text-[13px] font-semibold text-[#111827] flex items-center gap-2">
                            {c.recordName}
                            <span className="text-[10px] font-medium text-[#9CA3AF]">{c.recordType}</span>
                          </p>
                          <p className="text-[11px] text-[#9CA3AF]">Field: {c.fieldLabel ?? c.field} · {c.connectionName} · {timeAgo(c.createdAt)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => dismissMut.mutate(c.id)} className="flex items-center gap-1 text-[11px] text-[#9CA3AF] rounded-lg px-2.5 py-1.5 hover:bg-[#F9FAFB] transition-colors">
                          <X size={11} /> Dismiss
                        </button>
                        <button
                          onClick={() => { setResolveTarget(c); setResolvePick("orion"); setResolveValue(c.crmValue ?? ""); }}
                          className="flex items-center gap-1 text-[11px] font-medium text-white bg-[#111827] rounded-lg px-3 py-1.5 hover:bg-[#1F2937] transition-colors"
                        >
                          Resolve <ArrowUpRight size={10} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-[#E5E7EB] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[#9CA3AF] mb-1">Orion value</p>
                        <p className="text-[13px] text-[#111827] font-medium break-words">{c.orionValue ?? "—"}</p>
                      </div>
                      <div className="rounded-lg border border-[#FECACA] bg-[#FFF5F5] p-3">
                        <p className="text-[10px] uppercase tracking-wider text-[#EF4444] mb-1">CRM value · {c.connectionName}</p>
                        <p className="text-[13px] text-[#111827] font-medium break-words">{c.crmValue ?? "—"}</p>
                      </div>
                    </div>
                  </div>
                ))}

                {/* Resolve modal */}
                {resolveTarget && (
                  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={() => setResolveTarget(null)}>
                    <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                      <h3 className="text-[15px] font-semibold text-[#111827] mb-1">Resolve conflict</h3>
                      <p className="text-[12px] text-[#9CA3AF] mb-4">
                        {resolveTarget.recordName} · {resolveTarget.fieldLabel ?? resolveTarget.field}
                      </p>

                      <div className="grid grid-cols-2 gap-2 mb-3">
                        <div className="rounded-lg border border-[#E5E7EB] p-2.5">
                          <p className="text-[10px] text-[#9CA3AF] mb-0.5">Orion</p>
                          <p className="text-[12px] text-[#111827] font-medium break-words">{resolveTarget.orionValue ?? "—"}</p>
                        </div>
                        <div className="rounded-lg border border-[#FECACA] bg-[#FFF5F5] p-2.5">
                          <p className="text-[10px] text-[#EF4444] mb-0.5">CRM</p>
                          <p className="text-[12px] text-[#111827] font-medium break-words">{resolveTarget.crmValue ?? "—"}</p>
                        </div>
                      </div>

                      <div className="space-y-1.5 mb-3">
                        {([
                          { key: "orion", label: "Keep Orion value", desc: `"${resolveTarget.orionValue ?? ""}"` },
                          { key: "crm", label: "Use CRM value", desc: `"${resolveTarget.crmValue ?? ""}"` },
                        ] as const).map((opt) => (
                          <label key={opt.key} className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors ${resolvePick === opt.key ? "border-[#111827] bg-[#FAFAFA]" : "border-[#E5E7EB] hover:bg-[#FAFAFA]"}`}>
                            <input type="radio" name="resolve" checked={resolvePick === opt.key} onChange={() => { setResolvePick(opt.key); setResolveValue(""); }} className="mt-0.5 accent-[#111827]" />
                            <span className="flex-1">
                              <span className="block text-[13px] font-medium text-[#111827]">{opt.label}</span>
                              <span className="block text-[11px] text-[#9CA3AF]">{opt.desc}</span>
                            </span>
                          </label>
                        ))}
                        <label className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors ${resolvePick === "custom" ? "border-[#111827] bg-[#FAFAFA]" : "border-[#E5E7EB] hover:bg-[#FAFAFA]"}`}>
                          <input type="radio" name="resolve" checked={resolvePick === "custom"} onChange={() => { setResolvePick("custom"); setResolveValue(resolveTarget.crmValue ?? ""); }} className="mt-0.5 accent-[#111827]" />
                          <span className="flex-1">
                            <span className="block text-[13px] font-medium text-[#111827]">Custom value</span>
                            <input
                              value={resolveValue}
                              onChange={(e) => setResolveValue(e.target.value)}
                              className="mt-1 w-full text-[12px] rounded-md border border-[#E5E7EB] px-2.5 py-1.5 outline-none focus:border-[#111827]"
                              placeholder="Type a value…"
                            />
                          </span>
                        </label>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => setResolveTarget(null)} className="text-[12px] text-[#596374] px-3 py-2 hover:text-[#111827]">Cancel</button>
                        <button
                          onClick={() => resolveMut.mutate({
                            id: resolveTarget.id,
                            resolution: resolvePick,
                            value: resolvePick === "custom" ? resolveValue : undefined,
                            notes: `Resolved manually (${resolvePick})`,
                          })}
                          disabled={resolveMut.isPending}
                          className="flex items-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg px-4 py-2 hover:bg-[#1F2937] disabled:opacity-60"
                        >
                          {resolveMut.isPending && <Loader2 size={12} className="animate-spin" />} Apply resolution
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}