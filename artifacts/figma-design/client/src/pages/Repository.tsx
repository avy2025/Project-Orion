import { useState } from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import {
  ChevronRight,
  Plus,
  Search,
  Filter,
  Grid3X3,
  List,
  Download,
  Star,
  StarOff,
  MoreHorizontal,
  FileText,
  Sword,
  BookOpen,
  LayoutTemplate,
  BarChart2,
  Award,
  TrendingUp,
  Clock,
  Eye,
  Share2,
  FolderOpen,
  Folder,
  Tag,
  ArrowUpRight,
  Upload,
  ChevronDown,
  Users,
  Zap,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type DocKind = "battle-card" | "playbook" | "brief" | "template" | "report" | "case-study" | "competitive";

interface Doc {
  id: string;
  title: string;
  kind: DocKind;
  folder: string;
  description: string;
  author: string;
  updatedAt: string;
  views: number;
  pages: number;
  starred: boolean;
  tags: string[];
  aiScore?: number;
}

// ─── Config ───────────────────────────────────────────────────────────────────

const KIND_CONFIG: Record<DocKind, {
  label: string; color: string; bg: string; border: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = {
  "battle-card": { label: "Battle Card",    color: "#DC2626", bg: "#FEF2F2", border: "#FECACA", icon: Sword },
  playbook:      { label: "Playbook",       color: "#8B5CF6", bg: "#FAF5FF", border: "#DDD6FE", icon: BookOpen },
  brief:         { label: "Research Brief", color: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", icon: FileText },
  template:      { label: "Template",       color: "#0EA5E9", bg: "#F0F9FF", border: "#BAE6FD", icon: LayoutTemplate },
  report:        { label: "Report",         color: "#6366F1", bg: "#EEF2FF", border: "#C7D2FE", icon: BarChart2 },
  "case-study":  { label: "Case Study",     color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", icon: Award },
  competitive:   { label: "Competitive",    color: "#F59E0B", bg: "#FFFBEB", border: "#FDE68A", icon: TrendingUp },
};

// ─── Document data ────────────────────────────────────────────────────────────

const docs: Doc[] = [
  {
    id: "d1",
    title: "Databricks vs. Snowflake — 2026 Battle Card",
    kind: "battle-card",
    folder: "Competitive Intel",
    description: "Head-to-head comparison covering product differentiation, pricing, win/loss patterns, and objection-handling scripts for the Databricks displacement play.",
    author: "Orion AI",
    updatedAt: "2h ago",
    views: 847,
    pages: 4,
    starred: true,
    tags: ["databricks", "competitive", "Q3-2026"],
    aiScore: 94,
  },
  {
    id: "d2",
    title: "Snowflake Cortex AI — Sales Playbook",
    kind: "playbook",
    folder: "Product Playbooks",
    description: "End-to-end playbook for positioning Cortex AI against external ML platforms. Includes discovery questions, demo flow, ROI calculator, and proof-of-concept guide.",
    author: "Orion AI",
    updatedAt: "1d ago",
    views: 512,
    pages: 12,
    starred: true,
    tags: ["cortex-ai", "ml-platform", "enterprise"],
    aiScore: 91,
  },
  {
    id: "d3",
    title: "Stripe Engineering — Account Intelligence Brief",
    kind: "brief",
    folder: "Account Briefs",
    description: "Comprehensive brief on Stripe's data infrastructure, key stakeholders, buying signals, and recommended next actions. Includes exec org chart and competitive risk assessment.",
    author: "Orion AI",
    updatedAt: "3h ago",
    views: 234,
    pages: 8,
    starred: false,
    tags: ["stripe", "pipeline-risk", "critical"],
    aiScore: 88,
  },
  {
    id: "d4",
    title: "Q3 2026 Pipeline Review Report",
    kind: "report",
    folder: "Reports",
    description: "Quarterly pipeline analysis covering 247 accounts, signal coverage, competitive exposure, and AI-recommended prioritisation. Total pipeline value: $47.2M.",
    author: "Orion AI",
    updatedAt: "Jul 30",
    views: 1203,
    pages: 24,
    starred: false,
    tags: ["q3-2026", "pipeline", "quarterly"],
    aiScore: 96,
  },
  {
    id: "d5",
    title: "Executive Cold Email Templates — Snowflake",
    kind: "template",
    folder: "Templates",
    description: "7 personalised email templates for C-suite outreach, segmented by buyer persona (CDO, CTO, CFO). Includes subject line variants and A/B test results.",
    author: "Orion AI",
    updatedAt: "Jul 28",
    views: 389,
    pages: 6,
    starred: false,
    tags: ["email", "templates", "c-suite"],
    aiScore: 82,
  },
  {
    id: "d6",
    title: "AWS Redshift Migration — Competitive Brief",
    kind: "competitive",
    folder: "Competitive Intel",
    description: "Signals, win/loss data, and messaging guidance for displacing AWS Redshift. Includes switching cost analysis and 90-day migration timeline.",
    author: "Orion AI",
    updatedAt: "Jul 27",
    views: 156,
    pages: 5,
    starred: false,
    tags: ["aws", "redshift", "displacement"],
    aiScore: 79,
  },
  {
    id: "d7",
    title: "Figma Data Team — Win Story",
    kind: "case-study",
    folder: "Case Studies",
    description: "Closed-won case study from the Figma data engineering team expansion. $640K ACV, 6-month sales cycle, 3 technical POCs. Replicable for similar design-tool companies.",
    author: "Orion AI",
    updatedAt: "Jul 25",
    views: 678,
    pages: 6,
    starred: true,
    tags: ["figma", "win-story", "design-tools"],
    aiScore: 97,
  },
  {
    id: "d8",
    title: "Mid-Market Discovery Call Template",
    kind: "template",
    folder: "Templates",
    description: "Structured discovery call guide for mid-market accounts (100–500 employees). 22 questions across 5 themes: current stack, pain points, timeline, budget, and stakeholders.",
    author: "Sales Ops",
    updatedAt: "Jul 22",
    views: 445,
    pages: 3,
    starred: false,
    tags: ["discovery", "mid-market", "templates"],
  },
  {
    id: "d9",
    title: "Cloudflare Expansion — Account Playbook",
    kind: "playbook",
    folder: "Account Briefs",
    description: "Tailored playbook for the Cloudflare expansion motion. Includes CDO introduction strategy, competitive risk mitigation, and 60-day action plan.",
    author: "Orion AI",
    updatedAt: "Jul 20",
    views: 198,
    pages: 9,
    starred: false,
    tags: ["cloudflare", "expansion", "risk"],
    aiScore: 85,
  },
];

// ─── Folder tree ──────────────────────────────────────────────────────────────

const folders = [
  { name: "All Documents",   count: 9,  open: true },
  { name: "Competitive Intel", count: 2, open: true },
  { name: "Product Playbooks", count: 2, open: false },
  { name: "Account Briefs",   count: 2, open: false },
  { name: "Reports",          count: 1, open: false },
  { name: "Templates",        count: 2, open: false },
  { name: "Case Studies",     count: 1, open: false },
];

const tags = ["databricks", "cortex-ai", "competitive", "pipeline-risk", "enterprise", "Q3-2026", "templates"];

// ─── Stats ────────────────────────────────────────────────────────────────────

const stats = [
  { label: "Total Documents", value: "247",  sub: "Across all folders",  icon: FileText,     color: "#3B82F6", bg: "#EFF6FF" },
  { label: "AI-Generated",    value: "189",  sub: "76% of library",      icon: Zap,          color: "#8B5CF6", bg: "#FAF5FF" },
  { label: "Battle Cards",    value: "34",   sub: "12 updated this mo",  icon: Sword,         color: "#DC2626", bg: "#FEF2F2" },
  { label: "Playbooks",       value: "28",   sub: "8 types covered",     icon: BookOpen,      color: "#16A34A", bg: "#F0FDF4" },
  { label: "Avg AI Score",    value: "88%",  sub: "Content quality",     icon: Award,         color: "#F59E0B", bg: "#FFFBEB" },
];

// ─── Doc card ─────────────────────────────────────────────────────────────────

function DocCard({ doc, view, selected, onClick }: {
  doc: Doc; view: "grid" | "list"; selected: boolean; onClick: () => void;
}) {
  const cfg = KIND_CONFIG[doc.kind];
  const KIcon = cfg.icon;

  if (view === "list") {
    return (
      <div
        onClick={onClick}
        className={`flex items-center gap-4 px-4 py-3 border-b border-[#F3F4F6] last:border-0 cursor-pointer transition-colors ${
          selected ? "bg-[#F9FAFB]" : "hover:bg-[#FAFAFA]"
        }`}
      >
        <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: cfg.bg }}>
          <KIcon size={14} style={{ color: cfg.color }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium text-[#111827] truncate">{doc.title}</p>
          <p className="text-[11px] text-[#9CA3AF]">{doc.folder} · {doc.pages}p · {doc.updatedAt}</p>
        </div>
        <span className="text-[10px] font-medium rounded-full px-2 py-0.5 shrink-0"
          style={{ color: cfg.color, backgroundColor: cfg.bg, border: `1px solid ${cfg.border}` }}>
          {cfg.label}
        </span>
        <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF] shrink-0">
          <Eye size={11} /> {doc.views.toLocaleString()}
        </div>
        {doc.starred && <Star size={12} className="text-[#F59E0B] fill-[#F59E0B] shrink-0" />}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`border rounded-[12px] p-4 cursor-pointer transition-all h-full flex flex-col ${
        selected
          ? "border-[#111827] bg-white shadow-[0px_4px_12px_rgba(0,0,0,0.08)]"
          : "border-[#E5E7EB] bg-white hover:shadow-[0px_2px_8px_rgba(0,0,0,0.05)] hover:border-[#D1D5DB]"
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: cfg.bg }}>
          <KIcon size={16} style={{ color: cfg.color }} />
        </div>
        <div className="flex items-center gap-1">
          {doc.starred && <Star size={12} className="text-[#F59E0B] fill-[#F59E0B]" />}
          <button className="w-6 h-6 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#374151] transition-colors">
            <MoreHorizontal size={13} />
          </button>
        </div>
      </div>

      <span className="text-[10px] font-medium rounded-full px-2 py-0.5 self-start mb-2"
        style={{ color: cfg.color, backgroundColor: cfg.bg, border: `1px solid ${cfg.border}` }}>
        {cfg.label}
      </span>

      <p className="text-[13px] font-semibold text-[#111827] mb-1.5 leading-snug flex-1">{doc.title}</p>
      <p className="text-[11px] text-[#596374] leading-relaxed mb-3 line-clamp-2">{doc.description}</p>

      {doc.aiScore && (
        <div className="flex items-center gap-1.5 mb-3">
          <div className="flex-1 h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-[#111827]" style={{ width: `${doc.aiScore}%` }} />
          </div>
          <span className="text-[10px] font-medium text-[#596374] shrink-0">AI {doc.aiScore}</span>
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] mt-auto pt-2 border-t border-[#F3F4F6]">
        <span className="flex items-center gap-1"><Clock size={10} /> {doc.updatedAt}</span>
        <span className="flex items-center gap-1"><Eye size={10} /> {doc.views.toLocaleString()}</span>
        <span className="flex items-center gap-1"><FileText size={10} /> {doc.pages}p</span>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const KIND_FILTERS = ["All", "Battle Card", "Playbook", "Brief", "Template", "Report", "Case Study"] as const;
type KindFilter = typeof KIND_FILTERS[number];

export default function Repository() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selectedId, setSelectedId] = useState<string>("d1");
  const [activeFolder, setActiveFolder] = useState("All Documents");
  const [kindFilter, setKindFilter] = useState<KindFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set(["All Documents", "Competitive Intel"]));

  const selected = docs.find((d) => d.id === selectedId)!;
  const selCfg = KIND_CONFIG[selected.kind];
  const SelIcon = selCfg.icon;

  const filtered = docs.filter((d) => {
    const matchesFolder = activeFolder === "All Documents" || d.folder === activeFolder;
    const matchesKind = kindFilter === "All" || selCfg.label === kindFilter ||
      KIND_CONFIG[d.kind].label === kindFilter;
    const matchesSearch = d.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFolder && matchesKind && matchesSearch;
  });

  function toggleFolder(name: string) {
    setOpenFolders(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  }

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="repository" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Repository</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">Content Library</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  Content Library
                  <span className="text-[12px] font-medium bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] rounded-full px-2.5 py-0.5">
                    247 documents
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  AI-generated battle cards, playbooks, briefs, and sales enablement content
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Upload size={12} /> Import
                </button>
                <button className="flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                  <Plus size={14} /> Generate Brief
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

            {/* ── 3-col body ── */}
            <div className="grid grid-cols-12 gap-5">

              {/* ── Left: folder tree ── */}
              <div className="col-span-3 space-y-4">

                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Folders</span>
                    <button className="w-5 h-5 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#374151] hover:bg-[#F3F4F6]">
                      <Plus size={12} />
                    </button>
                  </div>
                  <div className="p-2 space-y-0.5">
                    {folders.map(({ name, count }) => {
                      const isActive = activeFolder === name;
                      const isOpen = openFolders.has(name);
                      return (
                        <button
                          key={name}
                          onClick={() => { setActiveFolder(name); toggleFolder(name); }}
                          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                            isActive ? "bg-[#111827] text-white" : "text-[#374151] hover:bg-[#F9FAFB]"
                          }`}
                        >
                          {isOpen
                            ? <FolderOpen size={14} className={isActive ? "text-white" : "text-[#F59E0B]"} />
                            : <Folder size={14} className={isActive ? "text-white" : "text-[#9CA3AF]"} />
                          }
                          <span className="text-[13px] flex-1">{name}</span>
                          <span className={`text-[10px] font-mono ${isActive ? "text-white/60" : "text-[#9CA3AF]"}`}>{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tags */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Tags</span>
                  </div>
                  <div className="p-3 flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                      <button key={tag}
                        className="text-[11px] text-[#596374] bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#E5E7EB] rounded-md px-2 py-0.5 flex items-center gap-1 transition-colors">
                        <Tag size={9} className="text-[#9CA3AF]" /> {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recent activity */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Recently Viewed</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {docs.slice(0, 4).map((d) => {
                      const c = KIND_CONFIG[d.kind];
                      const DIcon = c.icon;
                      return (
                        <div key={d.id}
                          onClick={() => setSelectedId(d.id)}
                          className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-[#FAFAFA] cursor-pointer transition-colors">
                          <div className="w-6 h-6 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: c.bg }}>
                            <DIcon size={11} style={{ color: c.color }} />
                          </div>
                          <p className="text-[12px] text-[#374151] truncate flex-1 leading-snug">{d.title}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ── Center: document grid ── */}
              <div className="col-span-6 space-y-4">

                {/* Toolbar */}
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 bg-white border border-[#E5E7EB] rounded-lg px-3 py-2">
                    <Search size={13} className="text-[#9CA3AF] shrink-0" />
                    <input
                      type="text"
                      placeholder="Search documents, tags, or accounts…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="flex-1 text-[13px] text-[#111827] placeholder-[#9CA3AF] bg-transparent outline-none"
                    />
                  </div>
                  <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-2 bg-white hover:bg-[#F9FAFB] transition-colors">
                    <Filter size={12} /> Filter <ChevronDown size={11} />
                  </button>
                  <div className="flex bg-white border border-[#E5E7EB] rounded-lg p-0.5 gap-0.5">
                    {([["grid", Grid3X3], ["list", List]] as const).map(([v, Icon]) => (
                      <button key={v} onClick={() => setView(v)}
                        className={`w-7 h-7 flex items-center justify-center rounded transition-colors ${
                          view === v ? "bg-[#111827] text-white" : "text-[#9CA3AF] hover:text-[#374151]"
                        }`}>
                        <Icon size={13} />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Kind pills */}
                <div className="flex items-center gap-2 flex-wrap">
                  {KIND_FILTERS.map((k) => (
                    <button
                      key={k}
                      onClick={() => setKindFilter(k)}
                      className={`text-[12px] font-medium rounded-full px-3 py-1 border transition-colors whitespace-nowrap ${
                        kindFilter === k
                          ? "bg-[#111827] text-white border-[#111827]"
                          : "bg-white text-[#596374] border-[#E5E7EB] hover:bg-[#F9FAFB]"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>

                {/* Documents */}
                {view === "grid" ? (
                  <div className="grid grid-cols-2 gap-3">
                    {filtered.map((d) => (
                      <DocCard key={d.id} doc={d} view="grid" selected={selectedId === d.id} onClick={() => setSelectedId(d.id)} />
                    ))}
                  </div>
                ) : (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                    {filtered.map((d) => (
                      <DocCard key={d.id} doc={d} view="list" selected={selectedId === d.id} onClick={() => setSelectedId(d.id)} />
                    ))}
                  </div>
                )}

                {filtered.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <FileText size={32} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">No documents match this filter</p>
                  </div>
                )}
              </div>

              {/* ── Right: document detail ── */}
              <div className="col-span-3 space-y-4">

                {/* Preview card */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Document</span>
                    <div className="flex items-center gap-1">
                      {[Share2, Download].map((Icon, i) => (
                        <button key={i} className="w-6 h-6 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#374151] hover:bg-[#F3F4F6] transition-colors">
                          <Icon size={12} />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mock document preview */}
                  <div className="mx-4 my-3 border border-[#E5E7EB] rounded-lg overflow-hidden" style={{ height: 140 }}>
                    <div className="h-6 flex items-center px-3 gap-1.5" style={{ backgroundColor: selCfg.bg, borderBottom: `1px solid ${selCfg.border}` }}>
                      <SelIcon size={11} style={{ color: selCfg.color }} />
                      <span className="text-[10px] font-medium truncate" style={{ color: selCfg.color }}>{selCfg.label}</span>
                    </div>
                    <div className="bg-white p-3 space-y-1.5">
                      {[70, 100, 85, 60, 90, 45].map((w, i) => (
                        <div key={i} className={`h-1.5 rounded-full bg-[#F3F4F6]`} style={{ width: `${w}%` }} />
                      ))}
                      <div className="flex gap-1.5 pt-1">
                        {[40, 55, 35].map((w, i) => (
                          <div key={i} className="h-6 rounded bg-[#F3F4F6]" style={{ width: `${w}%` }} />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-medium rounded-full px-2 py-0.5"
                        style={{ color: selCfg.color, backgroundColor: selCfg.bg, border: `1px solid ${selCfg.border}` }}>
                        {selCfg.label}
                      </span>
                      {selected.starred && <Star size={11} className="text-[#F59E0B] fill-[#F59E0B]" />}
                    </div>
                    <p className="text-[13px] font-semibold text-[#111827] mb-1 leading-snug">{selected.title}</p>
                    <p className="text-[11px] text-[#596374] leading-relaxed mb-3">{selected.description}</p>

                    {/* Meta */}
                    <div className="space-y-1.5 mb-3">
                      {[
                        { label: "Folder",  value: selected.folder },
                        { label: "Author",  value: selected.author },
                        { label: "Updated", value: selected.updatedAt },
                        { label: "Pages",   value: `${selected.pages} pages` },
                        { label: "Views",   value: selected.views.toLocaleString() },
                      ].map(({ label, value }) => (
                        <div key={label} className="flex items-center justify-between">
                          <span className="text-[11px] text-[#9CA3AF]">{label}</span>
                          <span className="text-[11px] font-medium text-[#374151]">{value}</span>
                        </div>
                      ))}
                    </div>

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1 mb-4">
                      {selected.tags.map((t) => (
                        <span key={t} className="text-[10px] bg-[#F3F4F6] text-[#596374] border border-[#E5E7EB] rounded px-1.5 py-0.5">{t}</span>
                      ))}
                    </div>

                    {/* AI score bar */}
                    {selected.aiScore && (
                      <div className="mb-4">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[11px] text-[#9CA3AF]">AI Quality Score</span>
                          <span className="text-[11px] font-semibold text-[#111827]">{selected.aiScore}%</span>
                        </div>
                        <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-[#111827]" style={{ width: `${selected.aiScore}%` }} />
                        </div>
                      </div>
                    )}

                    <button className="w-full flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors">
                      Open document <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>

                {/* Related docs */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Related Documents</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {docs.filter((d) => d.id !== selectedId).slice(0, 3).map((d) => {
                      const c = KIND_CONFIG[d.kind];
                      const RIcon = c.icon;
                      return (
                        <div key={d.id} onClick={() => setSelectedId(d.id)}
                          className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-[#FAFAFA] cursor-pointer transition-colors">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: c.bg }}>
                            <RIcon size={12} style={{ color: c.color }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[12px] font-medium text-[#111827] truncate leading-snug">{d.title}</p>
                            <p className="text-[10px] text-[#9CA3AF]">{c.label} · {d.updatedAt}</p>
                          </div>
                          <ChevronRight size={12} className="text-[#D1D5DB] shrink-0" />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Who's using */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Used By</span>
                  </div>
                  <div className="px-4 py-3 space-y-2">
                    {[
                      { name: "Competitive Displacement", views: 312, icon: TrendingUp, color: "#EF4444" },
                      { name: "QBR Follow-up Sequence",   views: 96,  icon: BookOpen,   color: "#8B5CF6" },
                      { name: "NVIDIA Partnership Play",  views: 56,  icon: Users,      color: "#0EA5E9" },
                    ].map(({ name, views, icon: Icon, color }) => (
                      <div key={name} className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: color + "15" }}>
                          <Icon size={11} style={{ color }} />
                        </div>
                        <span className="text-[12px] text-[#374151] flex-1 truncate">{name}</span>
                        <span className="text-[11px] text-[#9CA3AF] font-mono shrink-0">{views}×</span>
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
