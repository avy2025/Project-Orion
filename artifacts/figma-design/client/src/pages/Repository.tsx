import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
  FolderOpen,
  Folder,
  Tag,
  ArrowUpRight,
  Upload,
  ChevronDown,
  AlertTriangle,
  Loader2,
  Zap,
  type LucideIcon,
} from "lucide-react";

// ─── Types (mirror lib/api-spec) ─────────────────────────────────────────────

type ApiKind = "battle_card" | "playbook" | "brief" | "report" | "template" | "case_study";

interface ApiDoc {
  id: string;
  folderId: string | null;
  folderName: string | null;
  title: string;
  description: string | null;
  kind: ApiKind;
  tags: string[];
  aiGenerated: boolean;
  aiQualityScore: number | null;
  contentType: string;
  source: string;
  authorName: string | null;
  sizeBytes: number;
  views: number;
  createdAt: string;
}

interface ApiDocDetail extends ApiDoc {
  content: string;
}

interface ApiFolder { id: string; name: string; count: number }
interface ApiTag { tag: string; count: number }

interface Stats {
  totalDocuments: number;
  aiGenerated: number;
  aiGeneratedPct: number;
  battleCards: number;
  playbooks: number;
  playbookTypes: number;
  avgAiScore: number;
}

// ─── Kind config ──────────────────────────────────────────────────────────────

const KIND_CONFIG: Record<ApiKind, {
  label: string; color: string; bg: string; border: string; icon: LucideIcon;
}> = {
  battle_card: { label: "Battle Card", color: "#DC2626", bg: "#FEF2F2", border: "#FECACA", icon: Sword },
  playbook:    { label: "Playbook",    color: "#8B5CF6", bg: "#FAF5FF", border: "#DDD6FE", icon: BookOpen },
  brief:       { label: "Research Brief", color: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", icon: FileText },
  template:    { label: "Template",    color: "#0EA5E9", bg: "#F0F9FF", border: "#BAE6FD", icon: LayoutTemplate },
  report:      { label: "Report",      color: "#6366F1", bg: "#EEF2FF", border: "#C7D2FE", icon: BarChart2 },
  case_study:  { label: "Case Study",  color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", icon: Award },
};

const KIND_FILTERS: Array<{ label: string; key: ApiKind | null }> = [
  { label: "All", key: null },
  { label: "Battle Card", key: "battle_card" },
  { label: "Playbook", key: "playbook" },
  { label: "Brief", key: "brief" },
  { label: "Template", key: "template" },
  { label: "Report", key: "report" },
  { label: "Case Study", key: "case_study" },
];

function formatBytes(b: number): string {
  if (!b) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

// ─── Doc card ────────────────────────────────────────────────────────────────

function DocCard({ doc, view, selected, onClick }: {
  doc: ApiDoc; view: "grid" | "list"; selected: boolean; onClick: () => void;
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
          <p className="text-[11px] text-[#9CA3AF]">{doc.folderName ?? "No folder"} · {formatBytes(doc.sizeBytes)} · {timeAgo(doc.createdAt)}</p>
        </div>
        <span className="text-[10px] font-medium rounded-full px-2 py-0.5 shrink-0"
          style={{ color: cfg.color, backgroundColor: cfg.bg, border: `1px solid ${cfg.border}` }}>
          {cfg.label}
        </span>
        <div className="flex items-center gap-1.5 text-[11px] text-[#9CA3AF] shrink-0">
          <Eye size={11} /> {doc.views.toLocaleString()}
        </div>
        {doc.aiGenerated && <Zap size={12} className="text-[#8B5CF6] shrink-0" />}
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
          {doc.aiGenerated && <Zap size={12} className="text-[#8B5CF6]" />}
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
      <p className="text-[11px] text-[#596374] leading-relaxed mb-3 line-clamp-2">{doc.description ?? "—"}</p>

      {doc.aiQualityScore != null && (
        <div className="flex items-center gap-1.5 mb-3">
          <div className="flex-1 h-1 bg-[#F3F4F6] rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-[#111827]" style={{ width: `${doc.aiQualityScore}%` }} />
          </div>
          <span className="text-[10px] font-medium text-[#596374] shrink-0">AI {doc.aiQualityScore}</span>
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-[#9CA3AF] mt-auto pt-2 border-t border-[#F3F4F6]">
        <span className="flex items-center gap-1"><Clock size={10} /> {timeAgo(doc.createdAt)}</span>
        <span className="flex items-center gap-1"><Eye size={10} /> {doc.views.toLocaleString()}</span>
        <span className="flex items-center gap-1"><FileText size={10} /> {formatBytes(doc.sizeBytes)}</span>
      </div>
    </div>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function Repository() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<ApiKind | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [limit, setLimit] = useState(24);
  const [openFolders, setOpenFolders] = useState<Set<string>>(new Set());

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // ── Queries ──
  const statsQ = useQuery<{ data: Stats }>({ queryKey: ["/api/documents/stats"] });
  const foldersQ = useQuery<{ data: ApiFolder[] }>({ queryKey: ["/api/documents/folders"] });
  const tagsQ = useQuery<{ data: ApiTag[] }>({ queryKey: ["/api/documents/tags"] });

  const docsParams = new URLSearchParams();
  if (activeFolderId) docsParams.set("folderId", activeFolderId);
  if (kindFilter) docsParams.set("kind", kindFilter);
  if (debouncedSearch) docsParams.set("search", debouncedSearch);
  if (activeTag) docsParams.set("tag", activeTag);
  docsParams.set("limit", String(limit));
  const docsUrl = `/api/documents?${docsParams.toString()}`;

  const docsQ = useQuery<{ data: ApiDoc[]; pagination: { total: number; hasMore: boolean } }>({
    queryKey: [docsUrl],
  });

  const detailQ = useQuery<{ data: ApiDocDetail }>({
    queryKey: [selectedId ? `/api/documents/${selectedId}` : "", "get"],
    enabled: Boolean(selectedId),
  });

  const viewMutation = useMutation({
    mutationFn: async (id: string) => {
      await fetch(`/api/documents/${id}/view`, { method: "POST", credentials: "include" });
    },
  });

  function selectDoc(id: string) {
    setSelectedId(id);
    if (!detailQ.data || detailQ.data.data.id !== id) {
      viewMutation.mutate(id);
    }
  }

  useEffect(() => {
    if (docsQ.data && docsQ.data.data.length > 0 && !selectedId) {
      setSelectedId(docsQ.data.data[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docsQ.data]);

  const stats = statsQ.data?.data;
  const folders = foldersQ.data?.data ?? [];
  const docs = docsQ.data?.data ?? [];
  const selected = detailQ.data?.data;
  const total = docsQ.data?.pagination.total ?? 0;
  const hasMore = docsQ.data?.pagination.hasMore ?? false;

  const statCards = stats
    ? [
        { label: "Total Documents", value: stats.totalDocuments.toLocaleString(), sub: "Across all folders", icon: FileText, color: "#3B82F6", bg: "#EFF6FF" },
        { label: "AI-Generated", value: stats.aiGenerated.toLocaleString(), sub: `${stats.aiGeneratedPct}% of library`, icon: Zap, color: "#8B5CF6", bg: "#FAF5FF" },
        { label: "Battle Cards", value: stats.battleCards.toLocaleString(), sub: "Ready-to-use", icon: Sword, color: "#DC2626", bg: "#FEF2F2" },
        { label: "Playbooks", value: stats.playbooks.toLocaleString(), sub: `${stats.playbookTypes} types covered`, icon: BookOpen, color: "#16A34A", bg: "#F0FDF4" },
        { label: "Avg AI Score", value: `${stats.avgAiScore}%`, sub: "Content quality", icon: Award, color: "#F59E0B", bg: "#FFFBEB" },
      ]
    : [];

  const selCfg = selected ? KIND_CONFIG[selected.kind] : null;
  const SelIcon = selCfg?.icon ?? FileText;

  function toggleFolder(name: string) {
    setOpenFolders((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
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
                    {stats ? `${stats.totalDocuments} documents` : "…"}
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  AI-generated battle cards, playbooks, briefs, and research reports
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 text-[12px] text-[#596374] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                  <Upload size={12} /> Import
                </button>
                <button className="flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                  <Plus size={14} /> New Document
                </button>
              </div>
            </div>

            {/* ── Stats strip ── */}
            {statCards.length > 0 && (
              <div className="grid grid-cols-5 gap-4">
                {statCards.map(({ label, value, sub, icon: Icon, color, bg }) => (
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
            )}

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
                    <button
                      onClick={() => { setActiveFolderId(null); setOpenFolders(new Set()); }}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                        activeFolderId === null
                          ? "bg-[#111827] text-white"
                          : "text-[#374151] hover:bg-[#F9FAFB]"
                      }`}
                    >
                      <FolderOpen size={14} className={activeFolderId === null ? "text-white" : "text-[#F59E0B]"} />
                      <span className="text-[13px] flex-1">All Documents</span>
                      <span className={`text-[10px] font-mono ${activeFolderId === null ? "text-white/60" : "text-[#9CA3AF]"}`}>
                        {folders.reduce((a, f) => a + f.count, 0)}
                      </span>
                    </button>
                    {folders.map((folder) => {
                      const isActive = activeFolderId === folder.id;
                      const isOpen = openFolders.has(folder.name);
                      return (
                        <button
                          key={folder.id}
                          onClick={() => { setActiveFolderId(folder.id); toggleFolder(folder.name); }}
                          className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                            isActive ? "bg-[#111827] text-white" : "text-[#374151] hover:bg-[#F9FAFB]"
                          }`}
                        >
                          {isOpen
                            ? <FolderOpen size={14} className={isActive ? "text-white" : "text-[#F59E0B]"} />
                            : <Folder size={14} className={isActive ? "text-white" : "text-[#9CA3AF]"} />
                          }
                          <span className="text-[13px] flex-1 truncate">{folder.name}</span>
                          <span className={`text-[10px] font-mono ${isActive ? "text-white/60" : "text-[#9CA3AF]"}`}>{folder.count}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tags */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Tags</span>
                    {activeTag && (
                      <button onClick={() => setActiveTag(null)} className="text-[10px] text-[#EF4444] font-medium flex items-center gap-1">
                        Clear <ChevronDown size={10} />
                      </button>
                    )}
                  </div>
                  <div className="p-3 flex flex-wrap gap-1.5">
                    {tagsQ.data?.data.length === 0 && (
                      <span className="text-[11px] text-[#9CA3AF]">No tags yet — generated reports carry their own.</span>
                    )}
                    {tagsQ.data?.data.map(({ tag, count }) => (
                      <button key={tag}
                        onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                        className={`text-[11px] rounded-md px-2 py-0.5 flex items-center gap-1 transition-colors ${
                          activeTag === tag
                            ? "bg-[#111827] text-white border border-[#111827]"
                            : "text-[#596374] bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#E5E7EB]"
                        }`}>
                        <Tag size={9} className={activeTag === tag ? "text-white/70" : "text-[#9CA3AF]"} /> {activeTag === tag ? tag : `${tag} · ${count}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Recently created */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Recently Added</span>
                  </div>
                  <div className="divide-y divide-[#F3F4F6]">
                    {docs.slice(0, 4).map((d) => {
                      const c = KIND_CONFIG[d.kind];
                      const DIcon = c.icon;
                      return (
                        <div key={d.id}
                          onClick={() => selectDoc(d.id)}
                          className="px-4 py-2.5 flex items-center gap-2.5 hover:bg-[#FAFAFA] cursor-pointer transition-colors">
                          <div className="w-6 h-6 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: c.bg }}>
                            <DIcon size={11} style={{ color: c.color }} />
                          </div>
                          <p className="text-[12px] text-[#374151] truncate flex-1 leading-snug">{d.title}</p>
                        </div>
                      );
                    })}
                    {!docsQ.isLoading && !docsQ.isError && docs.length === 0 && (
                      <p className="px-4 py-3 text-[12px] text-[#9CA3AF]">No documents yet.</p>
                    )}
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
                    {docsQ.isFetching && <Loader2 size={12} className="text-[#9CA3AF] animate-spin shrink-0" />}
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
                  {KIND_FILTERS.map(({ label, key }) => (
                    <button
                      key={label}
                      onClick={() => setKindFilter(kindFilter === key ? null : key)}
                      className={`text-[12px] font-medium rounded-full px-3 py-1 border transition-colors whitespace-nowrap ${
                        (kindFilter === key) || (key === null && kindFilter === null)
                          ? "bg-[#111827] text-white border-[#111827]"
                          : "bg-white text-[#596374] border-[#E5E7EB] hover:bg-[#F9FAFB]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Documents */}
                {docsQ.isLoading ? (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <Loader2 size={28} className="text-[#D1D5DB] animate-spin" />
                    <p className="text-[14px] text-[#9CA3AF]">Loading documents…</p>
                  </div>
                ) : docsQ.isError ? (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <AlertTriangle size={28} className="text-[#EF4444]" />
                    <p className="text-[14px] font-medium text-[#111827]">Documents could not be loaded</p>
                    <p className="text-[12px] text-[#9CA3AF]">Orion couldn't reach the API. Try again.</p>
                    <button
                      onClick={() => docsQ.refetch()}
                      className="flex items-center gap-1.5 text-[12px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors"
                    >
                      <Loader2 size={12} /> Retry
                    </button>
                  </div>
                ) : view === "grid" ? (
                  <div className="grid grid-cols-2 gap-3">
                    {docs.map((d) => (
                      <DocCard key={d.id} doc={d} view="grid" selected={selectedId === d.id} onClick={() => selectDoc(d.id)} />
                    ))}
                  </div>
                ) : (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                    {docs.map((d) => (
                      <DocCard key={d.id} doc={d} view="list" selected={selectedId === d.id} onClick={() => selectDoc(d.id)} />
                    ))}
                  </div>
                )}

                {!docsQ.isLoading && !docsQ.isError && docs.length === 0 && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                    <FileText size={32} className="text-[#D1D5DB]" />
                    <p className="text-[14px] text-[#9CA3AF]">No documents match this filter</p>
                    <p className="text-[12px] text-[#D1D5DB]">Export a Research session to Content Library to get started.</p>
                  </div>
                )}

                {hasMore && (
                  <div className="flex justify-center pt-1">
                    <button
                      onClick={() => setLimit((l) => l + 24)}
                      className="text-[12px] font-medium text-[#111827] border border-[#E5E7EB] bg-white rounded-lg px-4 py-2 hover:bg-[#F9FAFB] transition-colors">
                      Load more ({total - docs.length} remaining)
                    </button>
                  </div>
                )}
              </div>

              {/* ── Right: document detail ── */}
              <div className="col-span-3 space-y-4">
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Document</span>
                    <div className="flex items-center gap-1">
                      <button className="w-6 h-6 flex items-center justify-center rounded text-[#9CA3AF] hover:text-[#374151] hover:bg-[#F3F4F6] transition-colors">
                        <Download size={12} />
                      </button>
                    </div>
                  </div>

                  {detailQ.isLoading && !selected ? (
                    <div className="px-4 py-10 flex flex-col items-center gap-2">
                      <Loader2 size={20} className="text-[#D1D5DB] animate-spin" />
                      <p className="text-[12px] text-[#9CA3AF]">Loading document…</p>
                    </div>
                  ) : detailQ.isError ? (
                    <div className="px-4 py-10 flex flex-col items-center gap-2 text-center">
                      <AlertTriangle size={20} className="text-[#EF4444]" />
                      <p className="text-[12px] font-medium text-[#111827]">Document could not be loaded</p>
                      <p className="text-[11px] text-[#9CA3AF]">It may have been removed, or Orion can't reach the API.</p>
                      <button
                        onClick={() => detailQ.refetch()}
                        className="flex items-center gap-1.5 text-[11px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors mt-1"
                      >
                        <Loader2 size={11} /> Retry
                      </button>
                    </div>
                  ) : !selected ? (
                    <div className="px-4 py-10 flex flex-col items-center gap-2">
                      <FileText size={20} className="text-[#D1D5DB]" />
                      <p className="text-[12px] text-[#9CA3AF]">Select a document</p>
                    </div>
                  ) : detailQ.isLoading ? (
                    <div className="px-4 py-10 flex items-center justify-center">
                      <Loader2 size={20} className="text-[#D1D5DB] animate-spin" />
                    </div>
                  ) : (
                    <>
                      {/* Content preview from the real store */}
                      <div className="mx-4 my-3 border border-[#E5E7EB] rounded-lg overflow-hidden" style={{ height: 140 }}>
                        <div className="h-6 flex items-center px-3 gap-1.5" style={{ backgroundColor: selCfg!.bg, borderBottom: `1px solid ${selCfg!.border}` }}>
                          <SelIcon size={11} style={{ color: selCfg!.color }} />
                          <span className="text-[10px] font-medium truncate" style={{ color: selCfg!.color }}>{selCfg!.label}</span>
                        </div>
                        <div className="bg-white p-3 text-[10px] text-[#596374] leading-relaxed overflow-hidden h-full">
                          <p className="line-clamp-6 whitespace-pre-line">{selected.content.slice(0, 500)}</p>
                        </div>
                      </div>

                      <div className="px-4 pb-4">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-[10px] font-medium rounded-full px-2 py-0.5"
                            style={{ color: selCfg!.color, backgroundColor: selCfg!.bg, border: `1px solid ${selCfg!.border}` }}>
                            {selCfg!.label}
                          </span>
                          {selected.aiGenerated && <Zap size={11} className="text-[#8B5CF6]" />}
                        </div>
                        <p className="text-[13px] font-semibold text-[#111827] mb-1 leading-snug">{selected.title}</p>
                        <p className="text-[11px] text-[#596374] leading-relaxed mb-3">{selected.description ?? "No description."}</p>

                        <div className="space-y-1.5 mb-3">
                          {[
                            { label: "Folder", value: selected.folderName ?? "—" },
                            { label: "Author", value: selected.aiGenerated ? "Orion AI" : (selected.authorName ?? "—") },
                            { label: "Added", value: timeAgo(selected.createdAt) },
                            { label: "Size", value: formatBytes(selected.sizeBytes) },
                            { label: "Views", value: selected.views.toLocaleString() },
                          ].map(({ label, value }) => (
                            <div key={label} className="flex items-center justify-between">
                              <span className="text-[11px] text-[#9CA3AF]">{label}</span>
                              <span className="text-[11px] font-medium text-[#374151]">{value}</span>
                            </div>
                          ))}
                        </div>

                        {selected.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mb-4">
                            {selected.tags.map((t) => (
                              <span key={t} className="text-[10px] bg-[#F3F4F6] text-[#596374] border border-[#E5E7EB] rounded px-1.5 py-0.5">{t}</span>
                            ))}
                          </div>
                        )}

                        {selected.aiQualityScore != null && (
                          <div className="mb-4">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[11px] text-[#9CA3AF]">AI Quality Score</span>
                              <span className="text-[11px] font-semibold text-[#111827]">{selected.aiQualityScore}%</span>
                            </div>
                            <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                              <div className="h-full rounded-full bg-[#111827]" style={{ width: `${selected.aiQualityScore}%` }} />
                            </div>
                          </div>
                        )}

                        <button className="w-full flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors">
                          Open document <ArrowUpRight size={12} />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Related / usage */}
                {selected && (
                  <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                    <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                      <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Source</span>
                    </div>
                    <div className="px-4 py-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded flex items-center justify-center shrink-0" style={{ backgroundColor: (selected.aiGenerated ? "#FAF5FF" : "#F0F9FF") }}>
                          {selected.aiGenerated ? <Zap size={11} className="text-[#8B5CF6]" /> : <AlertTriangle size={11} className="text-[#0EA5E9]" />}
                        </div>
                        <span className="text-[12px] text-[#374151] flex-1 truncate">
                          {selected.aiGenerated
                            ? selected.source === "research_session" ? "Research Agent export" : "AI-generated"
                            : "Manual document"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded flex items-center justify-center shrink-0 bg-[#FEFFF0]">
                          <Tag size={11} className="text-[#F59E0B]" />
                        </div>
                        <span className="text-[12px] text-[#374151] flex-1 truncate">{selected.folderName ?? "Unfiled"}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}