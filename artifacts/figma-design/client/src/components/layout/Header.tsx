import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  History,
  Flag,
  ChevronRight,
  CheckCheck,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Zap,
  Info,
  GitMerge,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface HeaderProps {
  className?: string;
}

// ─── Notification Center (PRD §10.12, SRS §5.12 FR-NOT) ──────────────────────

type NotificationPriority = "critical" | "high" | "medium" | "informational";

interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  suggestedAction: string | null;
  priority: NotificationPriority;
  entityType: string | null;
  entityId: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

interface NotificationFeedResponse {
  data: AppNotification[];
  unread: number;
}

const PRIORITY_STYLE: Record<NotificationPriority, { color: string; bg: string }> = {
  critical:      { color: "#EF4444", bg: "#FEF2F2" },
  high:          { color: "#F59E0B", bg: "#FFFBEB" },
  medium:        { color: "#3B82F6", bg: "#EFF6FF" },
  informational: { color: "#9CA3AF", bg: "#F3F4F6" },
};

const TYPE_ICON: Record<string, LucideIcon> = {
  buying_signal:     Zap,
  contradiction:     AlertTriangle,
  agent_failure:     AlertTriangle,
  campaign_reply:    MessageSquare,
  campaign_milestone: CheckCircle2,
  crm_conflict:      GitMerge,
};

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString();
}

export function Header({ className }: HeaderProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const feedQuery = useQuery<NotificationFeedResponse, Error>({
    queryKey: ["/api/notifications"],
    refetchInterval: 30_000,
  });
  const feed = feedQuery.data;
  const unread = feed?.unread ?? 0;
  const items = feed?.data ?? [];

  // Close the panel on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const readAllMutation = useMutation({
    mutationFn: () => apiRequestNoThrow("POST", "/api/notifications/read-all"),
    onSuccess: () => {
      queryClient.setQueryData<NotificationFeedResponse>(["/api/notifications"], (old) =>
        old ? { data: old.data.map((n) => ({ ...n, read: true })), unread: 0 } : old);
    },
  });

  const readMutation = useMutation({
    mutationFn: (id: string) => apiRequestNoThrow("POST", `/api/notifications/${id}/read`),
    onSuccess: (_d, id) => {
      queryClient.setQueryData<NotificationFeedResponse>(["/api/notifications"], (old) => {
        if (!old) return old;
        const wasUnread = !old.data.find((n) => n.id === id)?.read;
        return {
          data: old.data.map((n) => (n.id === id ? { ...n, read: true } : n)),
          unread: wasUnread ? Math.max(0, old.unread - 1) : old.unread,
        };
      });
    },
  });

  const openItem = (n: AppNotification) => {
    if (!n.read) readMutation.mutate(n.id);
    setOpen(false);
    if (n.link) window.location.href = n.link;
  };

  return (
    <header
      className={cn(
        "h-16 bg-white border-b border-[#E5E7EB] flex items-center px-6 gap-6 shrink-0",
        className
      )}
    >
      {/* Navigation Links */}
      <nav className="flex items-center gap-6 shrink-0">
        <button className="text-[12px] font-bold text-black tracking-[0.24px] border-b-2 border-black pb-0.5 hover:opacity-80 transition-opacity">
          Workspaces
        </button>
        <button className="text-[12px] font-semibold text-[#596374] tracking-[0.24px] hover:text-black transition-colors">
          Recent
        </button>
        <button className="text-[12px] font-semibold text-[#596374] tracking-[0.24px] hover:text-black transition-colors">
          Pinned
        </button>
      </nav>

      {/* Search Bar */}
      <div className="flex-1 max-w-[480px]">
        <div className="relative bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg h-9 flex items-center px-3 gap-2 cursor-pointer hover:border-[#D1D5DB] transition-colors">
          <svg
            width="13"
            height="13"
            viewBox="0 0 13 13"
            fill="none"
            className="text-[#596374] shrink-0"
          >
            <circle cx="5.5" cy="5.5" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M9.5 9.5L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <span className="text-[#596374] text-[13px] font-normal flex-1 truncate">
            Search insights, targets, or commands (CMD+K)
          </span>
          <span className="text-[#596374] text-[10px] bg-white border border-[#E5E7EB] rounded px-1.5 py-0.5 font-medium shrink-0">
            ⌘K
          </span>
        </div>
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Action Icons */}
      <div className="flex items-center gap-1 shrink-0">
        <div className="relative" ref={panelRef}>
          <button
            onClick={() => setOpen((v) => !v)}
            className={cn(
              "w-8 h-8 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F7F8FA] transition-colors relative",
              open && "bg-[#F7F8FA] text-black",
            )}
          >
            <Bell size={15} />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-bold flex items-center justify-center">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>

          {/* Notification dropdown */}
          {open && (
            <div className="absolute right-0 top-10 w-[360px] bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0_8px_24px_rgba(0,0,0,0.12)] z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#F3F4F6] flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#111827]">Notifications</span>
                <button
                  onClick={() => readAllMutation.mutate()}
                  disabled={unread === 0 || readAllMutation.isPending}
                  className="flex items-center gap-1 text-[11px] text-[#3B82F6] hover:text-[#2563EB] disabled:text-[#9CA3AF] disabled:cursor-default transition-colors"
                >
                  {readAllMutation.isPending ? <Loader2 size={11} className="animate-spin" /> : <CheckCheck size={11} />}
                  Mark all read
                </button>
              </div>

              <div className="max-h-[380px] overflow-y-auto">
                {items.length === 0 && (
                  <div className="px-4 py-8 text-center">
                    <Info size={18} className="text-[#9CA3AF] mx-auto mb-2" />
                    <p className="text-[12px] text-[#596374]">
                      {feedQuery.isLoading ? "Loading notifications…" : "No notifications yet — approve research signals, replies, and agent events will land here."}
                    </p>
                  </div>
                )}
                {items.map((n) => {
                  const style = PRIORITY_STYLE[n.priority] ?? PRIORITY_STYLE.medium;
                  const Icon = TYPE_ICON[n.type] ?? (n.type === "agent_failure" ? AlertTriangle : Info);
                  return (
                    <button
                      key={n.id}
                      onClick={() => openItem(n)}
                      className={cn(
                        "w-full text-left px-4 py-3 border-b border-[#F3F4F6] last:border-0 hover:bg-[#FAFAFA] transition-colors flex gap-3",
                        n.read && "opacity-60",
                      )}
                    >
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                        style={{ backgroundColor: style.bg, color: style.color }}
                      >
                        <Icon size={13} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className={cn("text-[12px] leading-snug", n.read ? "text-[#596374]" : "text-[#111827] font-semibold")}>
                            {n.title}
                          </p>
                          {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#3B82F6] shrink-0 mt-1" />}
                        </div>
                        <p className="text-[11px] text-[#9CA3AF] leading-snug mt-0.5 line-clamp-2">{n.body}</p>
                        <div className="flex items-center gap-2 mt-1.5">
                          <span className="text-[10px] font-medium uppercase tracking-wide rounded px-1.5 py-0.5"
                            style={{ color: style.color, backgroundColor: style.bg }}>
                            {n.priority}
                          </span>
                          <span className="text-[10px] text-[#9CA3AF]">{timeAgo(n.createdAt)}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button className="w-8 h-8 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F7F8FA] transition-colors">
          <History size={15} />
        </button>
        <button className="w-8 h-8 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F7F8FA] transition-colors relative">
          <Flag size={15} />
          <span className="absolute top-1 right-1 w-2 h-2 bg-blue-500 rounded-full" />
        </button>
      </div>

      {/* Divider */}
      <div className="w-px h-6 bg-[#E5E7EB] shrink-0" />

      {/* Buttons */}
      <div className="flex items-center gap-2 shrink-0">
        <button className="h-[30px] px-3 text-[13px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors">
          Export
        </button>
        <button className="h-[30px] px-3 text-[13px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors flex items-center gap-1.5">
          <ChevronRight size={12} className="opacity-70" />
          Run AI
        </button>
      </div>

      {/* Avatar */}
      <button className="w-8 h-8 rounded-full overflow-hidden shrink-0 border-2 border-[#E5E7EB] hover:border-[#D1D5DB] transition-colors bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
        <span className="text-white text-[11px] font-bold">SJ</span>
      </button>
    </header>
  );
}

// ─── Local fetch helper (no toast — silent failure is acceptable for a feed) ──

async function apiRequestNoThrow(method: string, url: string): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    credentials: "include",
  });
  if (!res.ok) throw new Error(`${res.status}: ${res.statusText}`);
  return res;
}