import { Bell, History, Flag, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface HeaderProps {
  className?: string;
}

export function Header({ className }: HeaderProps) {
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
        <button className="w-8 h-8 flex items-center justify-center rounded-lg text-[#596374] hover:bg-[#F7F8FA] transition-colors">
          <Bell size={15} />
        </button>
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
