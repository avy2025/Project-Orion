import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  Network,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Filter,
  RefreshCw,
  Download,
  ChevronRight,
  Building2,
  User,
  Zap,
  MoreHorizontal,
  ArrowUpRight,
  AlertTriangle,
  Route,
  Users,
  type LucideIcon,
} from "lucide-react";

// ─── Types (mirror the API contract) ─────────────────────────────────────────

type NodeKind = "account" | "contact" | "signal";

interface ApiGraphNode {
  id: string;
  type: string;
  entityType: string;
  entityId: string;
  label: string;
  meta?: string | null;
  influence?: number | null;
}

interface ApiGraphEdge {
  id: string;
  source: string;
  target: string;
  relationshipType: string;
  label?: string | null;
  strength: number;
  confidence: number;
  verified: boolean;
}

interface GraphDto {
  nodes: ApiGraphNode[];
  edges: ApiGraphEdge[];
  totalNodes: number;
  totalEdges: number;
}

interface PlacedNode {
  n: ApiGraphNode;
  kind: NodeKind;
  cx: number;
  cy: number;
  r: number;
}

// ─── Config ──────────────────────────────────────────────────────────────────

const NODE_COLOR: Record<NodeKind, { fill: string; stroke: string; text: string }> = {
  account: { fill: "#EFF6FF", stroke: "#3B82F6", text: "#1D4ED8" },
  contact: { fill: "#F0FDF4", stroke: "#22C55E", text: "#15803D" },
  signal: { fill: "#FFFBEB", stroke: "#F59E0B", text: "#B45309" },
};

const KIND_ICON: Record<NodeKind, LucideIcon> = {
  account: Building2,
  contact: User,
  signal: Zap,
};

const KIND_LABEL: Record<NodeKind, string> = {
  account: "Accounts",
  contact: "Contacts",
  signal: "Technologies",
};

function kindOf(type: string): NodeKind {
  return type === "company" ? "account" : type === "contact" ? "contact" : "signal";
}

interface EdgeStyle {
  color: string;
  dash: boolean;
  width: number;
}

function edgeStyle(e: ApiGraphEdge): EdgeStyle {
  if (e.relationshipType === "competes_with" || e.relationshipType === "acquired")
    return { color: "#EF4444", dash: false, width: 2 };
  if (e.relationshipType === "employs") return { color: "#22C55E", dash: false, width: 2 };
  if (e.relationshipType === "uses_technology") return { color: "#F59E0B", dash: false, width: 1.5 };
  if (e.strength >= 70) return { color: "#3B82F6", dash: false, width: 3 };
  if (e.strength >= 40) return { color: "#CBD5E1", dash: true, width: 1.5 };
  return { color: "#CBD5E1", dash: true, width: 1.5 };
}

// ─── Layout: radial placement grouped by type ────────────────────────────────

function layoutGraph(nodes: ApiGraphNode[], edges: ApiGraphEdge[]): PlacedNode[] {
  const deg = new Map<string, number>();
  edges.forEach((e) => {
    deg.set(e.source, (deg.get(e.source) ?? 0) + 1);
    deg.set(e.target, (deg.get(e.target) ?? 0) + 1);
  });

  const seedOf = (s: string) => {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  };

  const rFor = (n: ApiGraphNode): number => {
    const d = deg.get(n.id) ?? 0;
    if (kindOf(n.type) === "account") return 22 + Math.min(14, d * 2);
    if (kindOf(n.type) === "contact") return 14 + Math.min(6, d * 2);
    return 12;
  };

  const cx = 430;
  const cy = 270;
  const groups: Record<NodeKind, ApiGraphNode[]> = {
    account: nodes.filter((n) => kindOf(n.type) === "account"),
    contact: nodes.filter((n) => kindOf(n.type) === "contact"),
    signal: nodes.filter((n) => kindOf(n.type) === "signal"),
  };
  const ringRadius: Record<NodeKind, number> = { account: 150, contact: 200, signal: 260 };
  const startingAngle: Record<NodeKind, number> = { account: -Math.PI / 2, contact: 0.2, signal: -0.8 };

  const placed = new Map<string, PlacedNode>();
  (["account", "contact", "signal"] as NodeKind[]).forEach((kind) => {
    const members = groups[kind];
    members.forEach((n, i) => {
      const angle =
        startingAngle[kind] +
        (i / Math.max(1, members.length)) * Math.PI * 2 +
        ((seedOf(n.id) % 60) / 60) * 0.4;
      placed.set(n.id, {
        n,
        kind,
        cx: cx + Math.cos(angle) * ringRadius[kind],
        cy: cy + Math.sin(angle) * ringRadius[kind],
        r: rFor(n),
      });
    });
  });

  return nodes.map((n) => placed.get(n.id)!);
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function Graph() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeKinds, setActiveKinds] = useState<Set<NodeKind>>(
    () => new Set<NodeKind>(["account", "contact", "signal"]),
  );
  const [focusedEntity, setFocusedEntity] = useState<string | null>(null);
  const [pathTo, setPathTo] = useState<string | null>(null);
  const [pathResult, setPathResult] = useState<string[] | null>(null);
  const [pathLoading, setPathLoading] = useState(false);

  const graphQuery = useQuery<{ data: GraphDto }>({
    queryKey: ["/api/graph"],
    queryFn: () =>
      fetch(
        `/api/graph${focusedEntity ? `?entity_id=${encodeURIComponent(focusedEntity)}` : ""}`,
        { credentials: "include" },
      ).then((r) => {
        if (!r.ok) throw new Error("Failed to load graph");
        return r.json();
      }),
  });

  const graph = graphQuery.data?.data ?? null;
  const placed = useMemo(() => (graph ? layoutGraph(graph.nodes, graph.edges) : []), [graph]);
  const edges = graph?.edges ?? [];

  const selected = placed.find((p) => p.n.id === selectedId) ?? null;
  const connected = useMemo(() => {
    const c = new Set<string>();
    edges.forEach((e) => {
      if (e.source === selectedId) c.add(e.target);
      if (e.target === selectedId) c.add(e.source);
    });
    return c;
  }, [edges, selectedId]);

  const visibleNodeIds = useMemo(
    () => new Set(placed.filter((p) => activeKinds.has(p.kind)).map((p) => p.n.id)),
    [placed, activeKinds],
  );

  function toggleKind(k: NodeKind) {
    setActiveKinds((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }

  async function runPath(startId: string, endId: string) {
    if (!startId || !endId || startId === endId) return;
    setPathLoading(true);
    setPathResult(null);
    try {
      const res = await fetch(
        `/api/graph/path?start=${encodeURIComponent(startId)}&end=${encodeURIComponent(endId)}&max_hops=3`,
        { credentials: "include" },
      );
      if (!res.ok) {
        setPathResult(["none"]);
        return;
      }
      const json = await res.json();
      setPathResult(json.data?.path ?? ["none"]);
    } catch {
      setPathResult(["none"]);
    } finally {
      setPathLoading(false);
    }
  }

  const stats = useMemo(() => {
    const accounts = placed.filter((p) => p.kind === "account").length;
    const contacts = placed.filter((p) => p.kind === "contact").length;
    const techs = placed.filter((p) => p.kind === "signal").length;
    const risk = edges.filter((e) => e.relationshipType === "competes_with").length;
    return [
      { label: "Accounts", value: String(accounts), icon: Building2, color: "#3B82F6", bg: "#EFF6FF" },
      { label: "Connections", value: String(edges.length), icon: Network, color: "#8B5CF6", bg: "#FAF5FF" },
      { label: "Technologies", value: String(techs), icon: Zap, color: "#F59E0B", bg: "#FFFBEB" },
      { label: "Contacts", value: String(contacts), icon: Users, color: "#22C55E", bg: "#F0FDF4" },
      { label: "At Risk", value: String(risk), icon: AlertTriangle, color: "#EF4444", bg: "#FEF2F2" },
    ];
  }, [placed, edges]);

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="graph" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Graph</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">Account Relationship Graph</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  Account Relationship Graph
                  {graph && (
                    <span className="text-[12px] font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] rounded-full px-2.5 py-0.5 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse inline-block" />
                      Live sync
                    </span>
                  )}
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Evidence-backed relationships between companies, contacts, and technologies
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/graph"] })}
                  className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                >
                  <RefreshCw size={12} /> Sync
                </button>
                <button
                  onClick={() => setFocusedEntity(focusedEntity ? null : (selected?.n.entityId ?? null))}
                  className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                >
                  <Filter size={12} /> {focusedEntity ? "Clear focus" : "Focus"}
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Download size={12} /> Export
                </button>
              </div>
            </div>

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

            <div className="grid grid-cols-12 gap-4">

              <div className="col-span-3 space-y-4">

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Node Types</span>
                  </div>
                  <div className="p-3 space-y-1">
                    {(["account", "contact", "signal"] as NodeKind[]).map((k) => {
                      const col = NODE_COLOR[k];
                      const Icon = KIND_ICON[k];
                      const count = placed.filter((p) => p.kind === k).length;
                      const on = activeKinds.has(k);
                      return (
                        <button key={k} onClick={() => toggleKind(k)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${on ? "bg-[#F9FAFB]" : "opacity-40"}`}>
                          <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: col.fill, border: `1.5px solid ${col.stroke}` }}>
                            <Icon size={11} style={{ color: col.text }} />
                          </div>
                          <span className="text-[13px] text-[#111827] font-medium flex-1 capitalize">{KIND_LABEL[k]}</span>
                          <span className="text-[11px] text-[#9CA3AF] font-mono">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Edge Legend</span>
                  </div>
                  <div className="p-4 space-y-2.5">
                    {[
                      { label: "Strong link (≥70)", color: "#3B82F6", dash: false },
                      { label: "Employs", color: "#22C55E", dash: false },
                      { label: "Uses technology", color: "#F59E0B", dash: false },
                      { label: "Risk / competitor", color: "#EF4444", dash: false },
                      { label: "Weak / unverified", color: "#CBD5E1", dash: true },
                    ].map(({ label, color, dash }) => (
                      <div key={label} className="flex items-center gap-2.5">
                        <svg width="28" height="8" className="shrink-0">
                          <line x1="0" y1="4" x2="28" y2="4" stroke={color} strokeWidth="2" strokeDasharray={dash ? "4 3" : undefined} />
                        </svg>
                        <span className="text-[12px] text-[#596374]">{label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center gap-2">
                    <Route size={12} className="text-[#8B5CF6]" />
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Multi-hop Discovery</span>
                  </div>
                  <div className="p-3 space-y-2.5">
                    <p className="text-[11px] text-[#596374] leading-snug">
                      Find an indirect, evidence-backed path from the selected node (FR-RG-02).
                    </p>
                    <select
                      value={pathTo ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPathTo(v);
                        if (selectedId && v) runPath(selectedId, v);
                      }}
                      className="w-full text-[12px] text-[#374151] border border-[#E5E7EB] rounded-lg px-2 py-1.5 bg-white"
                    >
                      <option value="">Jump to…</option>
                      {placed.map((p) => (
                        <option key={p.n.id} value={p.n.id}>{p.n.label}</option>
                      ))}
                    </select>
                    {!selectedId && <p className="text-[11px] text-[#9CA3AF]">Select a start node on the graph.</p>}
                    {pathLoading && <p className="text-[11px] text-[#8B5CF6]">Searching path…</p>}
                    {pathResult && pathResult[0] !== "none" && (
                      <div className="bg-[#FAF5FF] border border-[#E9D5FF] rounded-lg px-3 py-2">
                        <p className="text-[11px] font-medium text-[#7E22CE]">{pathResult.length - 1} hop(s) found</p>
                        <p className="text-[10px] text-[#6D28D9] mt-0.5 break-all">
                          {pathResult.map((id) => placed.find((p) => p.n.id === id)?.n.label ?? id).join(" → ")}
                        </p>
                      </div>
                    )}
                    {pathResult && pathResult[0] === "none" && (
                      <p className="text-[11px] text-[#EF4444]">No path within 3 hops.</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="col-span-6">
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden h-full" style={{ minHeight: 560 }}>
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Network Graph</span>
                    <div className="flex items-center gap-1">
                      {[ZoomIn, ZoomOut, Maximize2].map((Icon, i) => (
                        <button key={i} className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#F3F4F6] text-[#6B7280] transition-colors">
                          <Icon size={13} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative" style={{ height: 540 }}>
                    <div className="absolute inset-0 pointer-events-none"
                      style={{ backgroundImage: "radial-gradient(circle, #E5E7EB 1px, transparent 1px)", backgroundSize: "28px 28px" }} />
                    {graphQuery.isLoading ? (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <p className="text-[13px] text-[#9CA3AF]">Loading graph…</p>
                      </div>
                    ) : graphQuery.isError ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                        <AlertTriangle size={22} className="text-[#EF4444] mb-2" />
                        <p className="text-[13px] font-medium text-[#111827]">Graph could not be loaded</p>
                        <p className="text-[12px] text-[#9CA3AF] mt-1 max-w-[360px]">
                          Orion couldn't reach the API to build the relationship graph.
                        </p>
                        <button
                          onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/graph"] })}
                          className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors mt-4"
                        >
                          <RefreshCw size={12} /> Retry
                        </button>
                      </div>
                    ) : placed.length === 0 ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                        <Network size={22} className="text-[#9CA3AF] mb-2" />
                        <p className="text-[13px] font-medium text-[#111827]">No relationship data yet</p>
                        <p className="text-[12px] text-[#9CA3AF] mt-1 max-w-[360px]">
                          Run a research session or add companies to build the first evidence-backed
                          connections. Nodes will appear here once accounts, contacts, and
                          technologies are linked.
                        </p>
                      </div>
                    ) : (
                      <svg viewBox="0 0 860 540" width="100%" height="100%" className="relative" style={{ display: "block" }}>
                        {edges.map((e, i) => {
                          if (!visibleNodeIds.has(e.source) || !visibleNodeIds.has(e.target)) return null;
                          const s = placed.find((p) => p.n.id === e.source);
                          const t = placed.find((p) => p.n.id === e.target);
                          if (!s || !t) return null;
                          const style = edgeStyle(e);
                          let inPath = false;
                          if (pathResult && pathResult[0] !== "none") {
                            for (let k = 0; k + 1 < pathResult.length; k++) {
                              if ((pathResult[k] === e.source && pathResult[k + 1] === e.target) ||
                                (pathResult[k] === e.target && pathResult[k + 1] === e.source)) {
                                inPath = true;
                                break;
                              }
                            }
                          }
                          const isHighlight = hoveredId === e.source || hoveredId === e.target || selectedId === e.source || selectedId === e.target;
                          return (
                            <line key={i} x1={s.cx} y1={s.cy} x2={t.cx} y2={t.cy}
                              stroke={inPath ? "#8B5CF6" : style.color}
                              strokeWidth={inPath ? 3.5 : isHighlight ? style.width * 1.6 : style.width * 0.9}
                              strokeOpacity={inPath ? 0.95 : isHighlight ? 0.8 : 0.35}
                              strokeDasharray={style.dash ? "5 4" : undefined} />
                          );
                        })}

                        {placed.map(({ n, kind, cx, cy, r }) => {
                          if (!visibleNodeIds.has(n.id)) return null;
                          const col = NODE_COLOR[kind];
                          const isSelected = selectedId === n.id;
                          const isHovered = hoveredId === n.id;
                          const isConnected = connected.has(n.id);
                          const dimmed = !isSelected && !isConnected && !isHovered && selectedId !== null;
                          return (
                            <g key={n.id} style={{ cursor: "pointer" }}
                              onClick={() => setSelectedId(n.id)}
                              onMouseEnter={() => setHoveredId(n.id)}
                              onMouseLeave={() => setHoveredId(null)}>
                              {isSelected && (
                                <circle cx={cx} cy={cy} r={r + 7} fill="none" stroke={col.stroke} strokeWidth="2" strokeOpacity="0.4" strokeDasharray="4 3" />
                              )}
                              {(isHovered || isSelected) && (
                                <circle cx={cx} cy={cy} r={r + 4} fill={col.fill} fillOpacity="0.5" />
                              )}
                              <circle cx={cx} cy={cy} r={r} fill={col.fill} stroke={col.stroke}
                                strokeWidth={isSelected ? 2.5 : isHovered ? 2 : 1.5}
                                fillOpacity={dimmed ? 0.3 : 1} strokeOpacity={dimmed ? 0.2 : 1} />
                              <text x={cx} y={cy + r + 13} textAnchor="middle"
                                fontSize={r >= 20 ? 11 : 10} fontWeight={isSelected ? 600 : 400}
                                fill={dimmed ? "#D1D5DB" : "#374151"} fontFamily="Inter, sans-serif">
                                {n.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </div>
                </div>
              </div>

              <div className="col-span-3 space-y-4">

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Selected Node</span>
                    <button className="text-[#9CA3AF] hover:text-[#374151]">
                      <MoreHorizontal size={14} />
                    </button>
                  </div>
                  <div className="p-4">
                    {selected ? (
                      <>
                        <div className="flex items-start gap-3 mb-4">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
                            style={{ backgroundColor: NODE_COLOR[selected.kind].fill, borderColor: NODE_COLOR[selected.kind].stroke }}>
                            {(() => { const I = KIND_ICON[selected.kind]; return <I size={16} style={{ color: NODE_COLOR[selected.kind].text }} />; })()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold text-[#111827] leading-tight">{selected.n.label}</p>
                            <p className="text-[11px] text-[#596374] mt-0.5 leading-snug">{selected.n.meta ?? selected.n.entityType}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mb-4">
                          <div className="bg-[#F9FAFB] rounded-lg p-2.5">
                            <p className="text-[13px] font-semibold text-[#111827]">{connected.size}</p>
                            <p className="text-[10px] text-[#9CA3AF] mt-0.5 leading-tight">Connections</p>
                          </div>
                          <div className="bg-[#F9FAFB] rounded-lg p-2.5">
                            <p className="text-[13px] font-semibold text-[#111827]">{selected.n.influence != null ? `${selected.n.influence}%` : "—"}</p>
                            <p className="text-[10px] text-[#9CA3AF] mt-0.5 leading-tight">Influence</p>
                          </div>
                        </div>
                        <button className="w-full flex items-center justify-center gap-1.5 text-[12px] font-medium text-white bg-[#111827] hover:bg-[#1F2937] transition-colors rounded-lg py-2">
                          View Entity <ArrowUpRight size={12} />
                        </button>
                      </>
                    ) : (
                      <p className="text-[12px] text-[#9CA3AF]">Select a node in the graph to inspect its connections.</p>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Connections</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {selected ? (
                      edges.filter((e) => e.source === selectedId || e.target === selectedId).map((e) => {
                        const otherId = e.source === selectedId ? e.target : e.source;
                        const other = placed.find((p) => p.n.id === otherId);
                        if (!other) return null;
                        return (
                          <div key={e.id} className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-[#FAFAFA] transition-colors cursor-pointer"
                            onClick={() => setSelectedId(otherId)}>
                            <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 border"
                              style={{ backgroundColor: NODE_COLOR[other.kind].fill, borderColor: NODE_COLOR[other.kind].stroke }}>
                              {(() => { const I = KIND_ICON[other.kind]; return <I size={12} style={{ color: NODE_COLOR[other.kind].text }} />; })()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[12px] font-medium text-[#111827] truncate">{other.n.label}</p>
                              <p className="text-[10px] text-[#9CA3AF] truncate capitalize">{e.relationshipType.replace(/_/g, " ")} · strength {e.strength}</p>
                            </div>
                            <ChevronRight size={12} className="text-[#D1D5DB] shrink-0" />
                          </div>
                        );
                      })
                    ) : (
                      <p className="px-4 py-3 text-[12px] text-[#9CA3AF]">No selection.</p>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Graph Quality</span>
                  </div>
                  <div className="p-4 space-y-3">
                    {graph ? [
                      { label: "Verified edges", value: graph.edges.filter((e) => e.verified).length / Math.max(1, graph.edges.length) },
                      { label: "Avg strength", value: graph.edges.reduce((s, e) => s + e.strength, 0) / (Math.max(1, graph.edges.length) * 100) },
                      { label: "Avg confidence", value: graph.edges.reduce((s, e) => s + e.confidence, 0) / Math.max(1, graph.edges.length) },
                      { label: "Node coverage", value: graph.nodes.length / Math.max(1, graph.nodes.length) },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] text-[#596374]">{label}</span>
                          <span className="text-[12px] font-medium text-[#111827]">{Math.round(value * 100)}%</span>
                        </div>
                        <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${Math.round(value * 100)}%`, backgroundColor: "#3B82F6" }} />
                        </div>
                      </div>
                    )) : (
                      <p className="text-[12px] text-[#9CA3AF]">—</p>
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