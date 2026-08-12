import { cn } from "@/lib/utils";
import { Link, useLocation } from "wouter";
import {
  LayoutGrid,
  Brain,
  Search,
  Network,
  Clock,
  Megaphone,
  Bot,
  Archive,
  BarChart2,
  Settings,
  HelpCircle,
  Plug,
  Plus,
  ShieldCheck,
  UserCog,
} from "lucide-react";

const navItems = [
  { label: "Dashboard", href: "/", icon: LayoutGrid },
  { label: "Intelligence", href: "/intelligence", icon: Brain },
  { label: "Research", href: "/research", icon: Search },
  { label: "Graph", href: "/graph", icon: Network },
  { label: "Timeline", href: "/timeline", icon: Clock },
  { label: "Campaigns", href: "/campaigns", icon: Megaphone },
  { label: "Agents", href: "/agents", icon: Bot },
  { label: "Repository", href: "/repository", icon: Archive },
  { label: "Analytics", href: "/analytics", icon: BarChart2 },
  { label: "Integrations", href: "/settings/integrations", icon: Plug },
  { label: "Admin", href: "/admin", icon: UserCog },
  { label: "Trust Center", href: "/trust", icon: ShieldCheck },
];

interface SidebarProps {
  activePage?: string;
}

export function Sidebar({ activePage }: SidebarProps) {
  const [location] = useLocation();

  return (
    <aside className="fixed left-0 top-0 h-screen w-[260px] bg-[#0F1117] flex flex-col z-40 select-none">
      {/* Logo */}
      <div className="px-4 pt-5 pb-4 flex items-center gap-3 shrink-0">
        <div className="w-9 h-9 bg-black rounded-lg flex items-center justify-center shrink-0 border border-[#1F2533]">
          <span className="text-white font-bold text-base leading-none">O</span>
        </div>
        <div className="min-w-0">
          <p className="text-white font-semibold text-sm leading-tight truncate">
            Project Orion
          </p>
          <p className="text-[#4B5563] text-[10px] font-medium tracking-widest uppercase mt-0.5">
            Sales Intelligence
          </p>
        </div>
      </div>

      {/* New AI Task */}
      <div className="px-3 pb-4 shrink-0">
        <button className="w-full bg-[#1A1F2E] hover:bg-[#252B3B] text-white text-[13px] font-medium h-9 rounded-lg flex items-center justify-center gap-2 border border-[#2D3348] transition-colors cursor-pointer">
          <Plus size={13} />
          New AI Task
        </button>
      </div>

      {/* Nav Items */}
      <nav className="flex-1 px-2 overflow-y-auto space-y-0.5">
        {navItems.map((item) => {
          const isActive =
            activePage
              ? item.href === `/${activePage}` || (activePage === "dashboard" && item.href === "/")
              : location === item.href || (item.href === "/" && location === "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-[7px] rounded-lg text-[13px] transition-colors cursor-pointer",
                isActive
                  ? "bg-[#1E2235] text-white font-medium"
                  : "text-[#6B7280] hover:text-white hover:bg-[#161B2B]"
              )}
            >
              <Icon
                size={15}
                className={cn(
                  "shrink-0",
                  isActive ? "text-white" : "text-[#6B7280]"
                )}
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Bottom */}
      <div className="px-2 pb-4 shrink-0 border-t border-[#1A1F2E] pt-2 mt-1 space-y-0.5">
        <Link
          href="/settings"
          className="flex items-center gap-3 px-3 py-[7px] rounded-lg text-[13px] text-[#6B7280] hover:text-white hover:bg-[#161B2B] transition-colors cursor-pointer"
        >
          <Settings size={15} className="shrink-0" />
          Settings
        </Link>
        <Link
          href="/support"
          className="flex items-center gap-3 px-3 py-[7px] rounded-lg text-[13px] text-[#6B7280] hover:text-white hover:bg-[#161B2B] transition-colors cursor-pointer"
        >
          <HelpCircle size={15} className="shrink-0" />
          Support
        </Link>
      </div>
    </aside>
  );
}
