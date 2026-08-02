import { useState } from "react";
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
  Target,
  MoreHorizontal,
  ArrowUpRight,
  Clock,
  TrendingUp,
  AlertTriangle,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type NodeKind = "account" | "contact" | "signal" | "opportunity";

interface GraphNode {
  id: string;
  label: string;
  kind: NodeKind;
  cx: number;
  cy: number;
  r: number;
  sub?: string;
  highlight?: boolean;
}

interface GraphEdge {
  source: string;
  target: string;
  weight: number; // 1-3 stroke width multiplier
  kind?: "strong" | "weak" | "risk";
}

// ─── Graph Data ───────────────────────────────────────────────────────────────

const nodes: GraphNode[] = [
  // Accounts
  { id: "snowflake", label: "Snowflake", kind: "account", cx: 400, cy: 290, r: 34, sub: "Primary", highlight: true },
  { id: "databricks", label: "Databricks", kind: "account", cx: 620, cy: 160, r: 26, sub: "Competitor" },
  { id: "aws", label: "AWS Redshift", kind: "account", cx: 730, cy: 240, r: 22, sub: "Competitor" },
  { id: "stripe", label: "Stripe", kind: "account", cx: 175, cy: 400, r: 24, sub: "Account" },
  { id: "cloudflare", label: "Cloudflare", kind: "account", cx: 120, cy: 255, r: 22, sub: "Account" },
  { id: "figma", label: "Figma", kind: "account", cx: 270, cy: 145, r: 20, sub: "Account" },
  { id: "nvidia", label: "NVIDIA", kind: "account", cx: 560, cy: 400, r: 21, sub: "Account" },
  { id: "salesforce", label: "Salesforce", kind: "account", cx: 340, cy: 450, r: 20, sub: "Account" },

  // Contacts
  { id: "chen", label: "Sarah Chen", kind: "contact", cx: 295, cy: 215, r: 16, sub: "VP Data, Stripe" },
  { id: "liu", label: "Marcus Liu", kind: "contact", cx: 490, cy: 185, r: 16, sub: "Dir Eng, Snowflake" },
  { id: "park", label: "David Park", kind: "contact", cx: 510, cy: 310, r: 16, sub: "CTO, Figma" },
  { id: "walsh", label: "J. Walsh", kind: "contact", cx: 320, cy: 370, r: 14, sub: "VP Sales, Cloudflare" },
  { id: "rodriguez", label: "T. Rodriguez", kind: "contact", cx: 490, cy: 440, r: 14, sub: "AE, NVIDIA" },
  { id: "kim", label: "Alice Kim", kind: "contact", cx: 200, cy: 320, r: 14, sub: "CTO, Stripe" },

  // Signals
  { id: "sig_hire", label: "Hiring Surge", kind: "signal", cx: 640, cy: 330, r: 13, sub: "+47 ML roles" },
  { id: "sig_budget", label: "Budget Q4", kind: "signal", cx: 415, cy: 155, r: 13, sub: "$2.4M unlock" },
  { id: "sig_eval", label: "Tool Eval", kind: "signal", cx: 580, cy: 460, r: 12, sub: "Databricks POC" },
  { id: "sig_exec", label: "Exec Change", kind: "signal", cx: 220, cy: 185, r: 12, sub: "New CDO hired" },
  { id: "sig_conf", label: "Summit 2025", kind: "signal", cx: 685, cy: 185, r: 11, sub: "Data + AI event" },
  { id: "sig_news", label: "Earnings Call", kind: "signal", cx: 440, cy: 490, r: 11, sub: "Q2 beat by 8%" },
  { id: "sig_g2", label: "G2 Reviews", kind: "signal", cx: 730, cy: 370, r: 11, sub: "847 reviews" },

  // Opportunities
  { id: "opp_expand", label: "Expansion", kind: "opportunity", cx: 465, cy: 355, r: 17, sub: "$420K ACV" },
  { id: "opp_logo", label: "New Logo", kind: "opportunity", cx: 115, cy: 360, r: 17, sub: "$180K ACV" },
  { id: "opp_displace", label: "Displacement", kind: "opportunity", cx: 670, cy: 280, r: 15, sub: "$320K ACV" },
];

const edges: GraphEdge[] = [
  // Snowflake hub
  { source: "snowflake", target: "liu", weight: 3, kind: "strong" },
  { source: "snowflake", target: "park", weight: 2, kind: "strong" },
  { source: "snowflake", target: "opp_expand", weight: 3, kind: "strong" },
  { source: "snowflake", target: "sig_budget", weight: 2, kind: "strong" },
  { source: "snowflake", target: "figma", weight: 2 },
  { source: "snowflake", target: "salesforce", weight: 1 },
  { source: "snowflake", target: "nvidia", weight: 1 },
  // Competitor edges
  { source: "databricks", target: "sig_conf", weight: 2, kind: "risk" },
  { source: "databricks", target: "sig_eval", weight: 3, kind: "risk" },
  { source: "databricks", target: "sig_hire", weight: 2, kind: "risk" },
  { source: "databricks", target: "opp_displace", weight: 2, kind: "risk" },
  { source: "aws", target: "databricks", weight: 1, kind: "risk" },
  { source: "aws", target: "sig_g2", weight: 1, kind: "risk" },
  // Stripe cluster
  { source: "stripe", target: "chen", weight: 2, kind: "strong" },
  { source: "stripe", target: "kim", weight: 2, kind: "strong" },
  { source: "stripe", target: "opp_logo", weight: 2 },
  { source: "stripe", target: "sig_eval", weight: 1, kind: "risk" },
  // Cloudflare
  { source: "cloudflare", target: "walsh", weight: 2 },
  { source: "cloudflare", target: "opp_logo", weight: 2 },
  { source: "cloudflare", target: "sig_exec", weight: 2 },
  // Figma
  { source: "figma", target: "park", weight: 2 },
  { source: "figma", target: "sig_exec", weight: 1 },
  { source: "figma", target: "chen", weight: 1, kind: "weak" },
  // NVIDIA
  { source: "nvidia", target: "rodriguez", weight: 2 },
  { source: "nvidia", target: "sig_hire", weight: 2 },
  { source: "nvidia", target: "sig_news", weight: 1 },
  // Contacts cross-links
  { source: "liu", target: "sig_budget", weight: 2 },
  { source: "park", target: "opp_expand", weight: 1 },
  { source: "walsh", target: "sig_eval", weight: 1, kind: "risk" },
  { source: "rodriguez", target: "sig_news", weight: 1 },
  // Salesforce
  { source: "salesforce", target: "walsh", weight: 1, kind: "weak" },
  { source: "salesforce", target: "sig_news", weight: 1 },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const NODE_COLOR: Record<NodeKind, { fill: string; stroke: string; text: string }> = {
  account:     { fill: "#EFF6FF", stroke: "#3B82F6", text: "#1D4ED8" },
  contact:     { fill: "#F0FDF4", stroke: "#22C55E", text: "#15803D" },
  signal:      { fill: "#FFFBEB", stroke: "#F59E0B", text: "#B45309" },
  opportunity: { fill: "#FAF5FF", stroke: "#A855F7", text: "#7E22CE" },
};

const EDGE_COLOR: Record<NonNullable<GraphEdge["kind"]> | "default", string> = {
  strong:  "#3B82F6",
  weak:    "#D1D5DB",
  risk:    "#EF4444",
  default: "#CBD5E1",
};

function nodeById(id: string) {
  return nodes.find((n) => n.id === id)!;
}

function edgesFor(id: string) {
  return edges.filter((e) => e.source === id || e.target === id);
}

function connectedNodes(id: string) {
  return edgesFor(id).map((e) => (e.source === id ? e.target : e.source));
}

// ─── Cluster list ─────────────────────────────────────────────────────────────

const clusters = [
  { label: "Snowflake Core", count: 8, color: "#3B82F6" },
  { label: "Competitor Zone", count: 5, color: "#EF4444" },
  { label: "Stripe Cluster", count: 4, color: "#22C55E" },
  { label: "Cloud Infra", count: 6, color: "#8B5CF6" },
  { label: "GTM Signals", count: 7, color: "#F59E0B" },
];

// ─── Right-panel data for selected node ───────────────────────────────────────

const nodeDetails: Record<string, {
  title: string;
  meta: string;
  stats: { label: string; value: string }[];
  connections: { name: string; role: string }[];
  signals: { label: string; time: string; tag: string; tagColor: string }[];
  arValue?: string;
}> = {
  snowflake: {
    title: "Snowflake Inc.",
    meta: "Primary Account · Cloud Data Platform",
    arValue: "$420K ACV",
    stats: [
      { label: "ARR Potential", value: "$420K" },
      { label: "Connections", value: "14" },
      { label: "Signals", value: "7 active" },
      { label: "Health Score", value: "87%" },
    ],
    connections: [
      { name: "Marcus Liu", role: "Dir. Engineering" },
      { name: "David Park", role: "CTO, Figma" },
      { name: "Jennifer Walsh", role: "VP Sales" },
    ],
    signals: [
      { label: "Budget Q4 unlock confirmed", time: "2h ago", tag: "Budget", tagColor: "#16A34A" },
      { label: "Hiring 47 ML/AI roles", time: "1d ago", tag: "Signal", tagColor: "#F59E0B" },
      { label: "Databricks tool eval detected", time: "3d ago", tag: "Risk", tagColor: "#EF4444" },
    ],
  },
  databricks: {
    title: "Databricks",
    meta: "Competitor · Data + AI Platform",
    stats: [
      { label: "Overlap Accounts", value: "3" },
      { label: "Win Rate vs", value: "61% ours" },
      { label: "Active Evals", value: "2" },
      { label: "Risk Score", value: "High" },
    ],
    connections: [
      { name: "Stripe Engineering", role: "Eval in progress" },
      { name: "Cloudflare", role: "Early discovery" },
    ],
    signals: [
      { label: "Delta Lake GA in 4 accounts", time: "5h ago", tag: "Risk", tagColor: "#EF4444" },
      { label: "Data + AI Summit 2025 announced", time: "2d ago", tag: "Event", tagColor: "#8B5CF6" },
    ],
  },
};

const DEFAULT_DETAIL = nodeDetails["snowflake"];

// ─── Component ────────────────────────────────────────────────────────────────

const kindLabel: Record<NodeKind, string> = {
  account: "Account",
  contact: "Contact",
  signal: "Signal",
  opportunity: "Opportunity",
};

const kindIcon: Record<NodeKind, React.ComponentType<{ size?: number; className?: string }>> = {
  account: Building2,
  contact: User,
  signal: Zap,
  opportunity: Target,
};

export default function Graph() {
  const [selectedId, setSelectedId] = useState<string>("snowflake");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeKinds, setActiveKinds] = useState<Set<NodeKind>>(
    new Set(["account", "contact", "signal", "opportunity"])
  );

  const selected = nodeById(selectedId);
  const detail = nodeDetails[selectedId] ?? DEFAULT_DETAIL;
  const connected = new Set(connectedNodes(selectedId));

  function toggleKind(k: NodeKind) {
    setActiveKinds((prev) => {
      const next = new Set(prev);
      if (next.has(k)) { next.delete(k); } else { next.add(k); }
      return next;
    });
  }

  const visibleNodeIds = new Set(nodes.filter((n) => activeKinds.has(n.kind)).map((n) => n.id));

  const stats = [
    { label: "Accounts", value: "247", icon: Building2, color: "#3B82F6", bg: "#EFF6FF" },
    { label: "Connections", value: "1,834", icon: Network, color: "#8B5CF6", bg: "#FAF5FF" },
    { label: "Signals", value: "89", icon: Zap, color: "#F59E0B", bg: "#FFFBEB" },
    { label: "Clusters", value: "12", icon: Target, color: "#22C55E", bg: "#F0FDF4" },
    { label: "At Risk", value: "7", icon: AlertTriangle, color: "#EF4444", bg: "#FEF2F2" },
  ];

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="graph" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Graph</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">Account Relationship Graph</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  Account Relationship Graph
                  <span className="text-[12px] font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] rounded-full px-2.5 py-0.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse inline-block" />
                    Live sync
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Visualise account networks, competitor clusters, and buying signals in real time
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <RefreshCw size={12} /> Sync
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Filter size={12} /> Filter
                </button>
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Download size={12} /> Export
                </button>
              </div>
            </div>

            {/* ── Stats strip ── */}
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

            {/* ── 3-col body ── */}
            <div className="grid grid-cols-12 gap-4">

              {/* ── Left panel ── */}
              <div className="col-span-3 space-y-4">

                {/* Node type filter */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Node Types</span>
                  </div>
                  <div className="p-3 space-y-1">
                    {(["account", "contact", "signal", "opportunity"] as NodeKind[]).map((k) => {
                      const col = NODE_COLOR[k];
                      const KIcon = kindIcon[k];
                      const count = nodes.filter((n) => n.kind === k).length;
                      const on = activeKinds.has(k);
                      return (
                        <button
                          key={k}
                          onClick={() => toggleKind(k)}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${on ? "bg-[#F9FAFB]" : "opacity-40"}`}
                        >
                          <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: col.fill, border: `1.5px solid ${col.stroke}` }}>
                            <KIcon size={11} style={{ color: col.text }} />
                          </div>
                          <span className="text-[13px] text-[#111827] font-medium flex-1 capitalize">{kindLabel[k]}</span>
                          <span className="text-[11px] text-[#9CA3AF] font-mono">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Clusters */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Clusters</span>
                    <span className="text-[11px] text-[#9CA3AF]">{clusters.length}</span>
                  </div>
                  <div className="p-3 space-y-0.5">
                    {clusters.map((c) => (
                      <div key={c.label} className="flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-[#F9FAFB] cursor-pointer transition-colors">
                        <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-[13px] text-[#374151] flex-1">{c.label}</span>
                        <span className="text-[11px] text-[#9CA3AF] font-mono">{c.count}</span>
                        <ChevronRight size={12} className="text-[#D1D5DB]" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Graph legend */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Edge Legend</span>
                  </div>
                  <div className="p-4 space-y-2.5">
                    {[
                      { label: "Strong link", color: "#3B82F6", dash: false },
                      { label: "Weak link", color: "#CBD5E1", dash: true },
                      { label: "Risk / competitor", color: "#EF4444", dash: false },
                    ].map(({ label, color, dash }) => (
                      <div key={label} className="flex items-center gap-2.5">
                        <svg width="28" height="8" className="shrink-0">
                          <line
                            x1="0" y1="4" x2="28" y2="4"
                            stroke={color}
                            strokeWidth="2"
                            strokeDasharray={dash ? "4 3" : undefined}
                          />
                        </svg>
                        <span className="text-[12px] text-[#596374]">{label}</span>
                      </div>
                    ))}
                    <div className="pt-1 border-t border-[#F3F4F6] space-y-2">
                      <p className="text-[10px] text-[#9CA3AF] uppercase tracking-wider font-medium">Node size</p>
                      <div className="flex items-center gap-2">
                        {[8, 13, 20].map((r) => (
                          <div key={r} className="flex items-center gap-1.5">
                            <div className="rounded-full bg-[#DBEAFE] border border-[#3B82F6]" style={{ width: r * 2, height: r * 2 }} />
                          </div>
                        ))}
                        <span className="text-[11px] text-[#9CA3AF]">= influence</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Center: graph canvas ── */}
              <div className="col-span-6">
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden h-full" style={{ minHeight: 560 }}>
                  {/* Toolbar */}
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

                  {/* SVG canvas */}
                  <div className="relative" style={{ height: 520 }}>
                    {/* subtle grid */}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundImage:
                          "radial-gradient(circle, #E5E7EB 1px, transparent 1px)",
                        backgroundSize: "28px 28px",
                      }}
                    />

                    <svg
                      viewBox="0 0 860 520"
                      width="100%"
                      height="100%"
                      className="relative"
                      style={{ display: "block" }}
                    >
                      {/* ── Edges ── */}
                      {edges.map((e, i) => {
                        const s = nodeById(e.source);
                        const t = nodeById(e.target);
                        if (!visibleNodeIds.has(e.source) || !visibleNodeIds.has(e.target)) return null;
                        const isHighlight =
                          hoveredId === e.source || hoveredId === e.target ||
                          selectedId === e.source || selectedId === e.target;
                        const col = EDGE_COLOR[e.kind ?? "default"];
                        return (
                          <line
                            key={i}
                            x1={s.cx} y1={s.cy}
                            x2={t.cx} y2={t.cy}
                            stroke={col}
                            strokeWidth={isHighlight ? e.weight * 1.8 : e.weight * 0.9}
                            strokeOpacity={isHighlight ? 0.8 : 0.3}
                            strokeDasharray={e.kind === "weak" ? "5 4" : undefined}
                          />
                        );
                      })}

                      {/* ── Nodes ── */}
                      {nodes.map((n) => {
                        if (!visibleNodeIds.has(n.id)) return null;
                        const col = NODE_COLOR[n.kind];
                        const isSelected = selectedId === n.id;
                        const isHovered = hoveredId === n.id;
                        const isConnected = connected.has(n.id);
                        const dimmed = !isSelected && !isConnected && !isHovered && selectedId !== "";
                        return (
                          <g
                            key={n.id}
                            style={{ cursor: "pointer" }}
                            onClick={() => setSelectedId(n.id)}
                            onMouseEnter={() => setHoveredId(n.id)}
                            onMouseLeave={() => setHoveredId(null)}
                          >
                            {/* selection ring */}
                            {isSelected && (
                              <circle
                                cx={n.cx} cy={n.cy}
                                r={n.r + 7}
                                fill="none"
                                stroke={col.stroke}
                                strokeWidth="2"
                                strokeOpacity="0.4"
                                strokeDasharray="4 3"
                              />
                            )}
                            {/* glow on hover */}
                            {(isHovered || isSelected) && (
                              <circle
                                cx={n.cx} cy={n.cy}
                                r={n.r + 4}
                                fill={col.fill}
                                fillOpacity="0.5"
                              />
                            )}
                            <circle
                              cx={n.cx} cy={n.cy}
                              r={n.r}
                              fill={col.fill}
                              stroke={col.stroke}
                              strokeWidth={isSelected ? 2.5 : isHovered ? 2 : 1.5}
                              fillOpacity={dimmed ? 0.3 : 1}
                              strokeOpacity={dimmed ? 0.2 : 1}
                            />
                            {/* label */}
                            <text
                              x={n.cx} y={n.cy + n.r + 13}
                              textAnchor="middle"
                              fontSize={n.r >= 24 ? 11 : 10}
                              fontWeight={isSelected ? 600 : 400}
                              fill={dimmed ? "#D1D5DB" : "#374151"}
                              fontFamily="Inter, sans-serif"
                            >
                              {n.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              </div>

              {/* ── Right panel ── */}
              <div className="col-span-3 space-y-4">

                {/* Selected node detail */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Selected Node</span>
                    <button className="text-[#9CA3AF] hover:text-[#374151]">
                      <MoreHorizontal size={14} />
                    </button>
                  </div>
                  <div className="p-4">
                    <div className="flex items-start gap-3 mb-4">
                      <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                        <Building2 size={16} className="text-[#3B82F6]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-semibold text-[#111827] leading-tight">{detail.title}</p>
                        <p className="text-[11px] text-[#596374] mt-0.5 leading-snug">{detail.meta}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-4">
                      {detail.stats.map(({ label, value }) => (
                        <div key={label} className="bg-[#F9FAFB] rounded-lg p-2.5">
                          <p className="text-[13px] font-semibold text-[#111827]">{value}</p>
                          <p className="text-[10px] text-[#9CA3AF] mt-0.5 leading-tight">{label}</p>
                        </div>
                      ))}
                    </div>

                    <button className="w-full flex items-center justify-center gap-1.5 text-[12px] font-medium text-white bg-[#111827] hover:bg-[#1F2937] transition-colors rounded-lg py-2">
                      View Account <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>

                {/* Top connections */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Top Connections</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {detail.connections.map(({ name, role }) => (
                      <div key={name} className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-[#FAFAFA] transition-colors cursor-pointer">
                        <div className="w-7 h-7 rounded-full bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center shrink-0">
                          <User size={12} className="text-[#16A34A]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-medium text-[#111827] truncate">{name}</p>
                          <p className="text-[10px] text-[#9CA3AF] truncate">{role}</p>
                        </div>
                        <ChevronRight size={12} className="text-[#D1D5DB] shrink-0" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent signals */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Recent Signals</span>
                  </div>
                  <div className="p-3 space-y-2">
                    {detail.signals.map(({ label, time, tag, tagColor }) => (
                      <div key={label} className="bg-[#F9FAFB] rounded-lg px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span
                            className="text-[10px] font-medium rounded-full px-2 py-0.5"
                            style={{ color: tagColor, backgroundColor: tagColor + "15", border: `1px solid ${tagColor}30` }}
                          >
                            {tag}
                          </span>
                          <span className="text-[10px] text-[#9CA3AF] flex items-center gap-1 shrink-0">
                            <Clock size={9} /> {time}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#374151] leading-snug">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Graph stats */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Graph Health</span>
                  </div>
                  <div className="p-4 space-y-3">
                    {[
                      { label: "Signal coverage", value: 78, color: "#16A34A" },
                      { label: "Contact depth", value: 62, color: "#3B82F6" },
                      { label: "Competitor overlap", value: 34, color: "#EF4444" },
                      { label: "Data freshness", value: 91, color: "#F59E0B" },
                    ].map(({ label, value, color }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] text-[#596374]">{label}</span>
                          <span className="text-[12px] font-medium text-[#111827]">{value}%</span>
                        </div>
                        <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${value}%`, backgroundColor: color }} />
                        </div>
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
