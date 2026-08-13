import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { apiRequest } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import {
  ChevronRight,
  Plus,
  Search,
  Filter,
  MoreHorizontal,
  Mail,
  Play,
  Pause,
  CheckCircle,
  Clock,
  TrendingUp,
  Users,
  Target,
  ArrowUpRight,
  Megaphone,
  CalendarDays,
  BarChart2,
  Zap,
  Edit3,
  Copy,
  Trash2,
  MessageSquare,
  Calendar,
  ChevronDown,
  Sparkles,
  Send,
  X,
  Loader2,
  Lightbulb,
  Check,
  AlertTriangle,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type CampaignStatus = "active" | "paused" | "draft" | "completed";
type CampaignType = "email" | "linkedin" | "abm" | "multi-channel";
type ApprovalState = "draft" | "pending_approval" | "approved" | "rejected" | "sent";

interface Campaign {
  id: string;
  name: string;
  status: CampaignStatus;
  channelType: CampaignType;
  segment: string | null;
  objective: string | null;
  targetAccounts: number;
  enrolled: number;
  sent: number;
  opens: number;
  replies: number;
  meetings: number;
  openRate: number;
  replyRate: number;
  startDate: string | null;
  daysRunning: number;
  aiScore: number;
  pendingApproval: number;
  createdBy: string | null;
}

interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  jobTitle: string | null;
  companyId: string | null;
}

interface PersonalizationElement {
  factId: string;
  factLabel: string;
  factValue: string;
  category: string;
  section: string;
}

interface OutreachMessage {
  id: string;
  campaignId: string;
  recipientId: string;
  contactId: string;
  contactName: string;
  jobTitle: string | null;
  companyName: string | null;
  channel: string;
  subject: string;
  body: string;
  aiGenerated: boolean;
  approvalState: ApprovalState;
  isFollowUp: boolean;
  followUpStep: number;
  confidenceScore: number | null;
  rationale: string | null;
  personalization: PersonalizationElement[];
  sentAt: string | null;
  repliedAt: string | null;
  replySnippet: string | null;
}

interface FollowUpRecommendation {
  message: OutreachMessage;
  recommendation: "continue" | "follow_up" | "escalate" | "stop";
  reason: string;
}

interface CampaignListResponse { data: Campaign[] }
interface OutreachListResponse { data: OutreachMessage[] }
interface ContactsResponse { data: Contact[] }

// ─── Config maps ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<CampaignStatus, { label: string; color: string; bg: string; border: string; icon: LucideIcon }> = {
  active:    { label: "Active",    color: "#16A34A", bg: "#F0FDF4", border: "#BBF7D0", icon: Play },
  paused:    { label: "Paused",    color: "#D97706", bg: "#FFFBEB", border: "#FDE68A", icon: Pause },
  draft:     { label: "Draft",     color: "#6B7280", bg: "#F9FAFB", border: "#E5E7EB", icon: Edit3 },
  completed: { label: "Completed", color: "#3B82F6", bg: "#EFF6FF", border: "#BFDBFE", icon: CheckCircle },
};

const TYPE_CONFIG: Record<CampaignType, { label: string; color: string; bg: string }> = {
  email:         { label: "Email",         color: "#8B5CF6", bg: "#FAF5FF" },
  linkedin:      { label: "LinkedIn",      color: "#0EA5E9", bg: "#F0F9FF" },
  abm:           { label: "ABM",           color: "#EC4899", bg: "#FDF2F8" },
  "multi-channel": { label: "Multi-channel", color: "#F59E0B", bg: "#FFFBEB" },
};

const APPROVAL_CONFIG: Record<ApprovalState, { label: string; color: string; bg: string }> = {
  draft:            { label: "Draft",            color: "#6B7280", bg: "#F9FAFB" },
  pending_approval: { label: "Awaiting approval", color: "#D97706", bg: "#FFFBEB" },
  approved:         { label: "Approved",          color: "#16A34A", bg: "#F0FDF4" },
  rejected:         { label: "Rejected",          color: "#DC2626", bg: "#FEF2F2" },
  sent:             { label: "Sent",              color: "#3B82F6", bg: "#EFF6FF" },
};

// ─── Performance donut (SVG) ──────────────────────────────────────────────────

function MiniDonut({ value, color, size = 40 }: { value: number; color: string; size?: number }) {
  const r = (size - 6) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ * (value / 100);
  const cx = size / 2;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="#F3F4F6" strokeWidth="5" />
      <circle cx={cx} cy={cx} r={r} fill="none" stroke={color} strokeWidth="5"
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
    </svg>
  );
}

// ─── Personalization Inspector (FR-OUT-05) ───────────────────────────────────

function PersonalizationInspector({ message }: { message: OutreachMessage }) {
  const [open, setOpen] = useState(false);
  if (!message.aiGenerated) return null;
  return (
    <div className="border border-[#EDE9FE] bg-[#FAF5FF]/40 rounded-lg">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2 text-[11px] font-medium text-[#7C3AED]"
      >
        <span className="flex items-center gap-1.5"><Lightbulb size={12} /> Why was this personalized?</span>
        <ChevronDown size={12} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 border-t border-[#EDE9FE] pt-2 space-y-2">
          {message.rationale && (
            <p className="text-[11px] text-[#6D28D9] leading-relaxed">{message.rationale}</p>
          )}
          {message.confidenceScore !== null && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[#596374]">Confidence</span>
              <div className="flex-1 h-1.5 bg-[#EDE9FE] rounded-full overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${message.confidenceScore}%`, backgroundColor: "#7C3AED" }} />
              </div>
              <span className="text-[10px] font-semibold text-[#7C3AED]">{message.confidenceScore}</span>
            </div>
          )}
          {message.personalization.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-wide text-[#9CA3AF] font-medium">Facts referenced from the Knowledge Repository</p>
              {message.personalization.map((p) => (
                <div key={p.factId} className="bg-white border border-[#EDE9FE] rounded-md px-2 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#374151] truncate">{p.factLabel}</span>
                    <span className="text-[9px] rounded bg-[#FAF5FF] text-[#7C3AED] px-1.5 py-0.5 shrink-0">{p.section}</span>
                  </div>
                  <p className="text-[10px] text-[#9CA3AF] truncate">{p.factValue}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Message draft card ───────────────────────────────────────────────────────

function MessageCard({
  message,
  onApprove,
  onReject,
  onSend,
  busy,
}: {
  message: OutreachMessage;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onSend: (id: string) => void;
  busy: boolean;
}) {
  const st = APPROVAL_CONFIG[message.approvalState];
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[12px] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-medium rounded-full px-2 py-0.5" style={{ color: st.color, backgroundColor: st.bg }}>
              {st.label}
            </span>
            {message.isFollowUp && (
              <span className="text-[10px] font-medium rounded-full px-2 py-0.5 bg-[#EFF6FF] text-[#3B82F6]">Follow-up #{message.followUpStep}</span>
            )}
          </div>
          <p className="text-[13px] font-semibold text-[#111827] leading-snug">{message.subject}</p>
          <p className="text-[11px] text-[#596374] mt-0.5">
            {message.contactName}{message.jobTitle ? ` · ${message.jobTitle}` : ""}
            {message.companyName ? ` · ${message.companyName}` : ""}
          </p>
        </div>
        {message.sentAt && (
          <span className="text-[10px] text-[#9CA3AF] flex items-center gap-1 shrink-0"><Clock size={9} /> {new Date(message.sentAt).toLocaleDateString()}</span>
        )}
      </div>

      <pre className="text-[12px] text-[#374151] whitespace-pre-wrap font-sans leading-relaxed bg-[#FAFAFA] rounded-lg p-3">{message.body}</pre>

      <PersonalizationInspector message={message} />

      {message.replySnippet && (
        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
          <p className="text-[10px] text-[#16A34A] font-medium mb-0.5 flex items-center gap-1"><MessageSquare size={10} /> Reply received</p>
          <p className="text-[11px] text-[#166534]">{message.replySnippet}</p>
        </div>
      )}

      {message.approvalState === "pending_approval" && (
        <div className="flex gap-2">
          <button
            disabled={busy}
            onClick={() => onApprove(message.id)}
            className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors disabled:opacity-50"
          >
            {busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Approve
          </button>
          <button
            disabled={busy}
            onClick={() => onReject(message.id)}
            className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#6B7280] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50"
          >
            <X size={12} /> Reject
          </button>
        </div>
      )}

      {message.approvalState === "approved" && (
        <button
          disabled={busy}
          onClick={() => onSend(message.id)}
          className="w-full flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#16A34A] text-white rounded-lg py-2 hover:bg-[#15803D] transition-colors disabled:opacity-50"
        >
          {busy ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Send (approve + send)
        </button>
      )}
    </div>
  );
}

// ─── Campaign row ─────────────────────────────────────────────────────────────

function CampaignRow({ campaign, selected, onClick }: {
  campaign: Campaign;
  selected: boolean;
  onClick: () => void;
}) {
  const st = STATUS_CONFIG[campaign.status];
  const tp = TYPE_CONFIG[campaign.channelType];
  const StIcon = st.icon;

  return (
    <div
      onClick={onClick}
      className={`border rounded-[12px] p-4 cursor-pointer transition-all ${
        selected
          ? "border-[#111827] bg-white shadow-[0px_4px_12px_rgba(0,0,0,0.08)]"
          : "border-[#E5E7EB] bg-white hover:shadow-[0px_2px_8px_rgba(0,0,0,0.05)] hover:border-[#D1D5DB]"
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[10px] font-medium rounded-full px-2 py-0.5 flex items-center gap-1"
              style={{ color: st.color, backgroundColor: st.bg, border: `1px solid ${st.border}` }}>
              <StIcon size={9} /> {st.label}
            </span>
            <span className="text-[10px] font-medium rounded-full px-2 py-0.5"
              style={{ color: tp.color, backgroundColor: tp.bg }}>
              {tp.label}
            </span>
            {campaign.pendingApproval > 0 && (
              <span className="text-[10px] font-medium rounded-full px-2 py-0.5 bg-[#FFFBEB] text-[#D97706] border border-[#FDE68A] flex items-center gap-1">
                <Clock size={9} /> {campaign.pendingApproval} need review
              </span>
            )}
          </div>
          <p className="text-[13px] font-semibold text-[#111827] leading-snug">{campaign.name}</p>
          <p className="text-[11px] text-[#9CA3AF] mt-0.5 truncate">{campaign.segment ?? "—"}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex items-center justify-center" style={{ width: 40, height: 40 }}>
            <MiniDonut value={campaign.aiScore} color="#111827" size={40} />
            <span className="absolute text-[9px] font-bold text-[#111827]" style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%) rotate(90deg)" }}>
              {campaign.aiScore}
            </span>
          </div>
        </div>
      </div>

      {campaign.status !== "draft" && campaign.targetAccounts > 0 && (
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-[#9CA3AF]">{campaign.enrolled} enrolled / {campaign.targetAccounts} targeted</span>
            <span className="text-[10px] font-medium text-[#374151]">{Math.round((campaign.enrolled / campaign.targetAccounts) * 100)}%</span>
          </div>
          <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
            <div className="h-full rounded-full"
              style={{
                width: `${(campaign.enrolled / campaign.targetAccounts) * 100}%`,
                backgroundColor: campaign.status === "completed" ? "#3B82F6" : campaign.status === "paused" ? "#D97706" : "#16A34A",
              }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2">
        {[
          { label: "Sent",     value: campaign.sent > 0 ? campaign.sent.toLocaleString() : "—" },
          { label: "Opens",    value: campaign.openRate > 0 ? `${campaign.openRate}%` : "—" },
          { label: "Replies",  value: campaign.replyRate > 0 ? `${campaign.replyRate}%` : "—" },
          { label: "Meetings", value: campaign.meetings > 0 ? String(campaign.meetings) : "—" },
        ].map(({ label, value }) => (
          <div key={label} className="bg-[#F9FAFB] rounded-lg px-2 py-1.5 text-center">
            <p className="text-[13px] font-semibold text-[#111827]">{value}</p>
            <p className="text-[9px] text-[#9CA3AF] uppercase tracking-wide mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {campaign.status !== "draft" && (
        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#F3F4F6]">
          <span className="text-[11px] text-[#9CA3AF] flex items-center gap-1">
            <Clock size={10} /> {campaign.startDate ? `Started ${new Date(campaign.startDate).toLocaleDateString()} · ${campaign.daysRunning}d running` : "Not started"}
          </span>
        </div>
      )}
    </div>
  );
}

// ─── New Campaign modal ───────────────────────────────────────────────────────

function NewCampaignModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [segment, setSegment] = useState("");
  const [objective, setObjective] = useState("");
  const [channelType, setChannelType] = useState<CampaignType>("email");
  const [contactIds, setContactIds] = useState<string[]>([]);

  const contactsQuery = useQuery<ContactsResponse, Error>({
    queryKey: ["/api/contacts"],
  });
  const contacts = contactsQuery.data?.data ?? [];

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/campaigns", {
        name,
        segment: segment || null,
        objective: objective || null,
        channelType,
        contactIds,
      });
      return res.json();
    },
    onSuccess: (resp) => {
      const created = resp?.data as Campaign;
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      toast({ title: "Campaign created", description: `"${created.name}" is ready as a draft.` });
      onClose();
    },
    onError: (e: Error) => toast({ title: "Create failed", description: e.message, variant: "destructive" }),
  });

  const toggle = (id: string) =>
    setContactIds((prev) => prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose.bind(null)}>
      <div className="bg-white rounded-[16px] w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-[16px] font-semibold text-[#111827]">New Campaign</h2>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#F3F4F6] text-[#9CA3AF]"><X size={14} /></button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-medium text-[#596374] block mb-1">Campaign name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Snowflake Competitive Displacement — Q3 2026"
              className="w-full text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 outline-none focus:border-[#111827]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#596374] block mb-1">Channel</label>
            <div className="flex gap-2">
              {(Object.keys(TYPE_CONFIG) as CampaignType[]).map((t) => {
                const tc = TYPE_CONFIG[t];
                return (
                  <button
                    key={t}
                    onClick={() => setChannelType(t)}
                    className={`flex-1 text-[12px] font-medium rounded-lg py-2 border transition-colors ${channelType === t ? "border-[#111827] text-[#111827]" : "border-[#E5E7EB] text-[#9CA3AF] hover:text-[#374151]"}`}
                  >
                    {tc.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#596374] block mb-1">Segment / target</label>
            <input value={segment} onChange={(e) => setSegment(e.target.value)} placeholder="e.g. Accounts evaluating Databricks"
              className="w-full text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 outline-none focus:border-[#111827]" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#596374] block mb-1">Objective (used for personalization)</label>
            <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="e.g. Generate qualified meetings"
              className="w-full text-[13px] border border-[#E5E7EB] rounded-lg px-3 py-2 outline-none focus:border-[#111827]" />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#596374] block mb-1">Enroll contacts ({contactIds.length} selected)</label>
            <div className="max-h-40 overflow-y-auto border border-[#E5E7EB] rounded-lg divide-y divide-[#F3F4F6]">
              {contacts.length === 0 && <p className="text-[12px] text-[#9CA3AF] p-3">No contacts yet. Add contacts in the Contacts module first.</p>}
              {contacts.map((c) => (
                <label key={c.id} className="flex items-center gap-2 px-3 py-2 hover:bg-[#FAFAFA] cursor-pointer">
                  <input type="checkbox" checked={contactIds.includes(c.id)} onChange={() => toggle(c.id)} className="accent-[#111827]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-medium text-[#111827] truncate">{c.firstName} {c.lastName}</p>
                    {c.jobTitle && <p className="text-[10px] text-[#9CA3AF] truncate">{c.jobTitle}</p>}
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 text-[13px] font-medium border border-[#E5E7EB] text-[#596374] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors">Cancel</button>
          <button
            disabled={!name || createMutation.isPending}
            onClick={() => createMutation.mutate()}
            className="flex-1 flex items-center justify-center gap-1.5 text-[13px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors disabled:opacity-50"
          >
            {createMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Create Campaign
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const FILTER_TABS = ["All", "Active", "Paused", "Draft", "Completed"] as const;
type FilterTab = typeof FILTER_TABS[number];

export default function Campaigns() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<FilterTab>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [messageFilter, setMessageFilter] = useState<ApprovalState | "all">("all");

  const listQuery = useQuery<CampaignListResponse, Error>({ queryKey: ["/api/campaigns"] });
  const campaigns = listQuery.data?.data ?? [];
  const listRefetch = () => queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });

  const selected = campaigns.find((c) => c.id === selectedId) ?? campaigns[0] ?? null;

  const outreachQuery = useQuery<OutreachListResponse, Error>({
    queryKey: ["/api/campaigns", selected?.id, "outreach"],
    enabled: !!selected?.id,
  });
  const messages = outreachQuery.data?.data ?? [];
  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => (b.sentAt ?? b.id).localeCompare(a.sentAt ?? a.id)),
    [messages],
  );

  const filtered = campaigns.filter((c) => {
    const matchesTab = activeTab === "All" || STATUS_CONFIG[c.status].label === activeTab;
    const q = searchQuery.toLowerCase();
    const matchesSearch = c.name.toLowerCase().includes(q) || (c.segment?.toLowerCase().includes(q) ?? false);
    return matchesTab && matchesSearch;
  });

  const activeCount = campaigns.filter((c) => c.status === "active").length;
  const totalSent = campaigns.reduce((s, c) => s + c.sent, 0);
  const totalReplies = campaigns.reduce((s, c) => s + c.replies, 0);
  const totalMeetings = campaigns.reduce((s, c) => s + c.meetings, 0);
  const activeCampaigns = campaigns.filter((c) => c.status === "active");
  const avgOpen = activeCampaigns.length > 0
    ? Math.round(activeCampaigns.reduce((s, c) => s + c.openRate, 0) / activeCampaigns.length)
    : 0;
  const avgReply = activeCampaigns.length > 0
    ? Math.round(activeCampaigns.reduce((s, c) => s + c.replyRate, 0) / activeCampaigns.length)
    : 0;
  const pendingTotal = campaigns.reduce((s, c) => s + c.pendingApproval, 0);

  const visibleMessages = sortedMessages.filter(
    (m) => messageFilter === "all" || m.approvalState === messageFilter,
  );

  // ── Mutations ───────────────────────────────────────────────────────────────

  const refreshCampaign = () => {
    if (selected) {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns", selected.id] });
      outreachQuery.refetch();
    }
    listRefetch();
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/campaigns/${selected?.id}/generate`, {});
      return res.json();
    },
    onSuccess: (resp) => {
      toast({ title: "Drafts generated", description: `${resp?.data?.generated ?? 0} AI drafts created — they now await your approval (FR-OUT-02).` });
      refreshCampaign();
    },
    onError: (e: Error) => toast({ title: "Generation failed", description: e.message, variant: "destructive" }),
  });

  const approveMutation = useMutation({
    mutationFn: (messageId: string) => apiRequest("POST", `/api/campaigns/${selected?.id}/messages/${messageId}/approve`),
    onSuccess: () => { toast({ title: "Draft approved", description: "The Email Agent draft was approved and can now be sent." }); refreshCampaign(); },
    onError: (e: Error) => toast({ title: "Approval failed", description: e.message, variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: (messageId: string) => apiRequest("POST", `/api/campaigns/${selected?.id}/messages/${messageId}/reject`),
    onSuccess: () => { toast({ title: "Draft rejected", description: "The draft stays stored as rejected — generate a new one to iterate." }); refreshCampaign(); },
    onError: (e: Error) => toast({ title: "Rejection failed", description: e.message, variant: "destructive" }),
  });

  const sendMutation = useMutation({
    mutationFn: (messageId: string) => apiRequest("POST", `/api/campaigns/${selected?.id}/messages/${messageId}/send`),
    onSuccess: () => { toast({ title: "Message sent", description: "Recorded as sent on the Communication Timeline." }); refreshCampaign(); },
    onError: (e: Error) => toast({ title: "Send failed", description: e.message, variant: "destructive" }),
  });

  const statusMutation = useMutation({
    mutationFn: (status: CampaignStatus) =>
      apiRequest("PATCH", `/api/campaigns/${selected?.id}/status`, { status }),
    onSuccess: () => { toast({ title: "Campaign updated" }); refreshCampaign(); },
    onError: (e: Error) => toast({ title: "Update failed", description: e.message, variant: "destructive" }),
  });

  const followUpMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/campaigns/${selected?.id}/follow-up/evaluate`);
      return res.json();
    },
    onSuccess: (resp) => {
      const items = (resp?.data ?? []) as FollowUpRecommendation[];
      const newDrafts = items.filter((i) => i.recommendation === "follow_up").length;
      toast({ title: "Follow-ups evaluated", description: `${newDrafts} follow-up draft(s) proposed — review them in the list below.` });
      refreshCampaign();
    },
    onError: (e: Error) => toast({ title: "Follow-up evaluation failed", description: e.message, variant: "destructive" }),
  });

  if (listQuery.isLoading && !selected) {
    return (
      <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
        <Sidebar activePage="campaigns" />
        <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
          <Header />
          <main className="flex-1 overflow-y-auto flex items-center justify-center">
            <div className="text-center space-y-3 flex items-center justify-center gap-2 text-[#9CA3AF]">
              <Loader2 size={20} className="animate-spin" />
              <p className="text-[14px]">Loading campaigns…</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (listQuery.isError && !selected) {
    return (
      <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
        <Sidebar activePage="campaigns" />
        <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
          <Header />
          <main className="flex-1 overflow-y-auto flex items-center justify-center">
            <div className="text-center space-y-3">
              <AlertTriangle size={32} className="text-[#EF4444] mx-auto" />
              <p className="text-[14px] font-medium text-[#111827]">Campaigns could not be loaded</p>
              <p className="text-[13px] text-[#9CA3AF] max-w-[380px] mx-auto">
                Orion couldn't reach the API. Check that the server is running and try again.
              </p>
              <button onClick={listRefetch} className="inline-flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
        <Sidebar activePage="campaigns" />
        <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
          <Header />
          <main className="flex-1 overflow-y-auto flex items-center justify-center">
            <div className="text-center space-y-3">
              <Megaphone size={32} className="text-[#D1D5DB] mx-auto" />
              <p className="text-[14px] text-[#9CA3AF]">No campaigns yet</p>
              <button onClick={() => setShowNew(true)} className="inline-flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                <Plus size={14} /> New Campaign
              </button>
            </div>
          </main>
        </div>
        {showNew && <NewCampaignModal onClose={() => setShowNew(false)} />}
      </div>
    );
  }

  const stSelected = STATUS_CONFIG[selected.status];
  const tpSelected = TYPE_CONFIG[selected.channelType];
  const SelStIcon = stSelected.icon;

  const stats = [
    { label: "Active Campaigns", value: String(activeCount), sub: `${pendingTotal} drafts need review`, icon: Megaphone, color: "#8B5CF6", bg: "#FAF5FF" },
    { label: "Emails Sent",      value: totalSent.toLocaleString(), sub: "Across all campaigns", icon: Mail, color: "#3B82F6", bg: "#EFF6FF" },
    { label: "Avg Open Rate",    value: `${avgOpen}%`, sub: "Active campaigns", icon: BarChart2, color: "#16A34A", bg: "#F0FDF4" },
    { label: "Avg Reply Rate",   value: `${avgReply}%`, sub: `${totalReplies} replies total`, icon: MessageSquare, color: "#F59E0B", bg: "#FFFBEB" },
    { label: "Meetings Booked",  value: String(totalMeetings), sub: "All campaigns", icon: CalendarDays, color: "#EC4899", bg: "#FDF2F8" },
  ];

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="campaigns" />
      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto space-y-5">

            {/* ── Page header ── */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#9CA3AF] mb-1">
                  <span>Campaigns</span>
                  <ChevronRight size={12} />
                  <span className="text-[#111827]">All Campaigns</span>
                </div>
                <h1 className="text-[22px] font-semibold text-[#111827] leading-tight tracking-tight flex items-center gap-2">
                  AI-Powered Campaigns
                  <span className="text-[12px] font-medium bg-[#F0FDF4] text-[#16A34A] border border-[#BBF7D0] rounded-full px-2.5 py-0.5">
                    {activeCount} running
                  </span>
                </h1>
                <p className="text-[13px] text-[#596374] mt-0.5">
                  Automated outreach sequences powered by account intelligence and buying signals
                </p>
              </div>
              <button onClick={() => setShowNew(true)} className="flex items-center gap-2 bg-[#111827] hover:bg-[#1F2937] text-white text-[13px] font-medium rounded-lg px-4 py-2 transition-colors">
                <Plus size={14} /> New Campaign
              </button>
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

              {/* ── Campaign list ── */}
              <div className="col-span-8 space-y-4">

                <div className="flex items-center gap-3">
                  <div className="flex bg-white border border-[#E5E7EB] rounded-lg p-1 gap-0.5">
                    {FILTER_TABS.map((tab) => (
                      <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`text-[12px] font-medium rounded-md px-3 py-1.5 transition-colors ${activeTab === tab ? "bg-[#111827] text-white" : "text-[#596374] hover:text-[#111827] hover:bg-[#F3F4F6]"}`}
                      >
                        {tab}
                        {tab !== "All" && (
                          <span className={`ml-1.5 text-[10px] rounded-full px-1.5 py-0.5 ${activeTab === tab ? "bg-white/20 text-white" : "bg-[#F3F4F6] text-[#9CA3AF]"}`}>
                            {campaigns.filter((c) => STATUS_CONFIG[c.status].label === tab).length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="flex-1 flex items-center gap-2 bg-white border border-[#E5E7EB] rounded-lg px-3 py-2">
                    <Search size={13} className="text-[#9CA3AF] shrink-0" />
                    <input
                      type="text"
                      placeholder="Search campaigns…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="flex-1 text-[13px] text-[#111827] placeholder-[#9CA3AF] bg-transparent outline-none"
                    />
                  </div>
                </div>

                {/* Campaign cards */}
                <div className="space-y-3">
                  {filtered.length > 0 ? filtered.map((c) => (
                    <CampaignRow
                      key={c.id}
                      campaign={c}
                      selected={selected.id === c.id}
                      onClick={() => setSelectedId(c.id)}
                    />
                  )) : (
                    <div className="bg-white border border-[#E5E7EB] rounded-[12px] py-16 flex flex-col items-center gap-3">
                      <Megaphone size={32} className="text-[#D1D5DB]" />
                      <p className="text-[14px] text-[#9CA3AF]">No campaigns match this filter</p>
                    </div>
                  )}
                </div>
              </div>

              {/* ── Right sidebar ── */}
              <div className="col-span-4 space-y-4">

                {/* Selected campaign detail */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Campaign Detail</span>
                    <button
                      onClick={() => followUpMutation.mutate()}
                      disabled={followUpMutation.isPending}
                      className="flex items-center gap-1 text-[11px] font-medium text-[#7C3AED] hover:text-[#6D28D9] transition-colors"
                    >
                      {followUpMutation.isPending ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />} Run Follow-Up Agent
                    </button>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-medium rounded-full px-2 py-0.5 flex items-center gap-1"
                        style={{ color: stSelected.color, backgroundColor: stSelected.bg, border: `1px solid ${stSelected.border}` }}>
                        <SelStIcon size={9} /> {stSelected.label}
                      </span>
                      <span className="text-[10px] font-medium rounded-full px-2 py-0.5"
                        style={{ color: tpSelected.color, backgroundColor: tpSelected.bg }}>
                        {tpSelected.label}
                      </span>
                    </div>
                    <p className="text-[13px] font-semibold text-[#111827] mb-1 leading-snug">{selected.name}</p>
                    <p className="text-[11px] text-[#9CA3AF] mb-4">{selected.segment ?? "No segment"}</p>

                    <div className="flex items-center gap-3 bg-[#F9FAFB] rounded-lg p-3 mb-4">
                      <div className="relative shrink-0">
                        <MiniDonut value={selected.aiScore} color="#111827" size={44} />
                        <span className="absolute text-[10px] font-bold text-[#111827]"
                          style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%) rotate(90deg)" }}>
                          {selected.aiScore}
                        </span>
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#111827]">AI Performance Score</p>
                        <p className="text-[11px] text-[#9CA3AF]">Engagement + draft grounding</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mb-4">
                      {[
                        { label: "Enrolled",   value: selected.enrolled, color: "#6B7280" },
                        { label: "Sent",       value: selected.sent ? selected.sent.toLocaleString() : "—", color: "#3B82F6" },
                        { label: "Opens",      value: selected.openRate > 0 ? `${selected.openRate}%` : "—", color: "#8B5CF6" },
                        { label: "Replies",    value: selected.replyRate > 0 ? `${selected.replyRate}%` : "—", color: "#F59E0B" },
                        { label: "Meetings",   value: selected.meetings, color: "#EC4899" },
                        { label: "Pending",    value: selected.pendingApproval, color: "#D97706" },
                      ].map(({ label, value, color }) => (
                        <div key={label} className="bg-[#F9FAFB] rounded-lg px-2.5 py-2 text-center">
                          <p className="text-[14px] font-semibold text-[#111827]">{value}</p>
                          <p className="text-[9px] uppercase tracking-wide font-medium mt-0.5" style={{ color }}>{label}</p>
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      {selected.status === "active" ? (
                        <button onClick={() => statusMutation.mutate("paused")} disabled={statusMutation.isPending}
                          className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#374151] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50">
                          <Pause size={12} /> Pause
                        </button>
                      ) : (
                        <button onClick={() => statusMutation.mutate("active")} disabled={statusMutation.isPending}
                          className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium border border-[#E5E7EB] text-[#374151] rounded-lg py-2 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50">
                          <Play size={12} /> {selected.status === "paused" ? "Resume" : "Activate"}
                        </button>
                      )}
                      <button
                        onClick={() => generateMutation.mutate()}
                        disabled={generateMutation.isPending || selected.status === "completed"}
                        className="flex-1 flex items-center justify-center gap-1.5 text-[12px] font-medium bg-[#111827] text-white rounded-lg py-2 hover:bg-[#1F2937] transition-colors disabled:opacity-50">
                        {generateMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} Generate Drafts
                      </button>
                    </div>
                  </div>
                </div>

                {/* Outreach drafts + approval workflow */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Outreach Drafts</span>
                    <span className="text-[10px] text-[#9CA3AF]">{messages.length} message(s)</span>
                  </div>
                  <div className="flex gap-1 px-3 pt-3 pb-1 flex-wrap">
                    {(["all", "pending_approval", "approved", "sent", "rejected"] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => setMessageFilter(f)}
                        className={`text-[10px] font-medium rounded-full px-2.5 py-1 transition-colors ${messageFilter === f ? "bg-[#111827] text-white" : "bg-[#F3F4F6] text-[#596374] hover:bg-[#E5E7EB]"}`}
                      >
                        {f === "all" ? "All" : APPROVAL_CONFIG[f].label}
                      </button>
                    ))}
                  </div>
                  <div className="p-3 space-y-3 max-h-[520px] overflow-y-auto">
                    {listQuery.isLoading && <p className="text-[12px] text-[#9CA3AF] py-4 text-center">Loading…</p>}
                    {outreachQuery.isError && (
                      <div className="flex flex-col items-center gap-2 py-8">
                        <AlertTriangle size={22} className="text-[#EF4444]" />
                        <p className="text-[12px] text-[#9CA3AF] text-center">Messages could not be loaded.</p>
                        <button onClick={() => outreachQuery.refetch()} className="flex items-center gap-1.5 text-[11px] font-medium text-[#111827] border border-[#E5E7EB] rounded-lg px-3 py-1.5 bg-white hover:bg-[#F9FAFB] transition-colors">
                          <RefreshCw size={11} /> Retry
                        </button>
                      </div>
                    )}
                    {!outreachQuery.isError && visibleMessages.length > 0 ? visibleMessages.map((m) => (
                      <MessageCard
                        key={m.id}
                        message={m}
                        onApprove={(id) => approveMutation.mutate(id)}
                        onReject={(id) => rejectMutation.mutate(id)}
                        onSend={(id) => sendMutation.mutate(id)}
                        busy={approveMutation.isPending || rejectMutation.isPending || sendMutation.isPending}
                      />
                    )) : (
                      <div className="flex flex-col items-center gap-2 py-8">
                        <Mail size={22} className="text-[#D1D5DB]" />
                        <p className="text-[12px] text-[#9CA3AF] text-center">
                          No messages{messageFilter !== "all" ? " in this state" : ""}. Generate drafts to personalize outreach from approved Knowledge Facts.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent activity */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-4 py-3">
                    <span className="text-[11px] font-medium uppercase tracking-[0.44px] text-[#596374]">Performance Snapshot</span>
                  </div>
                  <div className="p-4 space-y-3">
                    {[
                      { label: "Open rate (avg, active)",  yours: avgOpen,  color: "#16A34A" },
                      { label: "Reply rate (avg, active)", yours: avgReply, color: "#3B82F6" },
                      { label: "Meetings booked",          yours: totalMeetings, color: "#8B5CF6" },
                    ].map(({ label, yours, color }) => (
                      <div key={label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[12px] text-[#596374]">{label}</span>
                          <span className="text-[12px] font-semibold text-[#111827] flex items-center gap-1">
                            {yours}% <TrendingUp size={10} style={{ color }} />
                          </span>
                        </div>
                        <div className="h-2 bg-[#F3F4F6] rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, yours)}%`, backgroundColor: color }} />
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
      {showNew && <NewCampaignModal onClose={() => setShowNew(false)} />}
    </div>
  );
}