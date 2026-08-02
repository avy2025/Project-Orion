import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Building2,
  Globe,
  Users,
  MapPin,
  TrendingUp,
  TrendingDown,
  ExternalLink,
  ChevronRight,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Zap,
  Shield,
  Database,
  Code2,
  Cloud,
  Cpu,
  RefreshCw,
  Link2,
  Newspaper,
  BarChart3,
  DollarSign,
  UserCheck,
  Target,
  Star,
  ArrowUpRight,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

// ─── Mock Data ────────────────────────────────────────────────────────────────

const company = {
  name: "Snowflake Inc.",
  initials: "SF",
  tagline: "The Data Cloud",
  industry: "Cloud Data Platform",
  website: "snowflake.com",
  founded: 2012,
  employees: "7,400+",
  headquarters: "San Mateo, CA",
  ticker: "SNOW",
  exchange: "NYSE",
  marketCap: "$42.8B",
  revenue: "$3.2B ARR",
  accountOwner: "Sarah Jenkins",
  lastUpdated: "2h ago",
  engagementStage: "Active Evaluation",
  description:
    "Snowflake enables the Data Cloud—a global network where thousands of organizations mobilize data with near-unlimited scale, concurrency, and performance. Inside the Data Cloud, organizations unite their siloed data, easily discover and securely share governed data, and execute diverse analytic workloads.",
};

const aiSummary = {
  headline:
    "High-intent account with leadership transition. Recommend executive outreach within 14 days.",
  points: [
    "CEO transition (Jan 2024) creates a Q4 strategy review window — high-probability meeting opportunity.",
    "Cloud engineering headcount up 34% YoY. Signals active infrastructure expansion aligning with our core use case.",
    "Competitor contract expiring Q4 2025. Displacement opportunity estimated at $2.8M ARR.",
    "RFP issued for data pipeline tooling last week — direct match to our pipeline automation suite.",
  ],
  generatedAt: "Today, 9:41 AM",
};

const techStack = [
  { category: "Cloud Infrastructure", icon: Cloud, tools: ["AWS", "Azure", "Google Cloud"], color: "bg-blue-50 text-blue-700 border-blue-100" },
  { category: "Data & Analytics", icon: Database, tools: ["Spark", "dbt", "Tableau", "Looker"], color: "bg-purple-50 text-purple-700 border-purple-100" },
  { category: "DevOps", icon: Code2, tools: ["GitHub Actions", "Terraform", "Kubernetes"], color: "bg-orange-50 text-orange-700 border-orange-100" },
  { category: "Languages", icon: Cpu, tools: ["Python", "SQL", "Java", "Go"], color: "bg-green-50 text-green-700 border-green-100" },
  { category: "Security", icon: Shield, tools: ["Okta", "CrowdStrike", "Palo Alto"], color: "bg-red-50 text-red-700 border-red-100" },
  { category: "CRM & Sales", icon: Target, tools: ["Salesforce", "Outreach", "ZoomInfo"], color: "bg-indigo-50 text-indigo-700 border-indigo-100" },
];

const leadership = [
  { name: "Sridhar Ramaswamy", title: "Chief Executive Officer", tenure: "Jan 2024", signal: "New – key contact", signalType: "high", initials: "SR" },
  { name: "Michael Scarpelli", title: "Chief Financial Officer", tenure: "Nov 2019", signal: "Stable", signalType: "neutral", initials: "MS" },
  { name: "Chris Degnan", title: "Chief Revenue Officer", tenure: "2014", signal: "Stable", signalType: "neutral", initials: "CD" },
  { name: "Prasanna Krishnan", title: "SVP of Product", tenure: "Mar 2023", signal: "Key Influencer", signalType: "medium", initials: "PK" },
  { name: "Torsten Grabs", title: "VP of Engineering", tenure: "2016", signal: "Technical Decision Maker", signalType: "medium", initials: "TG" },
];

const funding = [
  { date: "Sep 2020", round: "IPO", amount: "$3.36B", investors: "NYSE: SNOW", valuation: "$33.0B", status: "Public" },
  { date: "Feb 2020", round: "Series G", amount: "$479M", investors: "Dragoneer, Salesforce Ventures", valuation: "$12.4B", status: "Complete" },
  { date: "Oct 2018", round: "Series F", amount: "$450M", investors: "Sequoia, Altimeter Capital", valuation: "$3.9B", status: "Complete" },
  { date: "Jan 2018", round: "Series E", amount: "$263M", investors: "Iconiq Capital, Sequoia", valuation: "$1.8B", status: "Complete" },
];

const hiringData = [
  { month: "Feb", count: 145, change: 0 },
  { month: "Mar", count: 178, change: 23 },
  { month: "Apr", count: 203, change: 14 },
  { month: "May", count: 167, change: -18 },
  { month: "Jun", count: 234, change: 40 },
  { month: "Jul", count: 289, change: 23 },
];

const topRoles = [
  { title: "Senior Cloud Architect", count: 14, dept: "Engineering", trend: "up" },
  { title: "Data Platform Engineer", count: 11, dept: "Engineering", trend: "up" },
  { title: "Enterprise Account Executive", count: 8, dept: "Sales", trend: "up" },
  { title: "ML Platform Engineer", count: 6, dept: "Engineering", trend: "up" },
  { title: "Product Manager, AI", count: 4, dept: "Product", trend: "stable" },
];

const news = [
  {
    title: "Snowflake Launches AI Data Cloud Platform with Native LLM Integrations",
    source: "TechCrunch",
    date: "3h ago",
    summary: "Snowflake announced expanded AI capabilities including native LLM support and vector search for enterprise workloads.",
    tag: "Product Launch",
    tagColor: "bg-blue-50 text-blue-700 border-blue-100",
  },
  {
    title: "Hiring Surge in Cloud Engineering at Snowflake",
    source: "LinkedIn Insights",
    date: "5h ago",
    summary: "24 new open reqs for senior cloud architects posted in the last 48 hours across EMEA region.",
    tag: "Hiring Signal",
    tagColor: "bg-amber-50 text-amber-700 border-amber-100",
  },
  {
    title: "Snowflake Q2 FY2025 Revenue Up 29% YoY, Beats Estimates",
    source: "Investor Relations",
    date: "2d ago",
    summary: "Product revenue of $829.3M exceeded analyst estimates. Net revenue retention rate at 128%.",
    tag: "Financial",
    tagColor: "bg-green-50 text-green-700 border-green-100",
  },
  {
    title: "Competitor mention in Databricks 10-K",
    source: "SEC EDGAR",
    date: "3d ago",
    summary: "Our flagship product was cited as a primary competitive risk factor in Databricks' recent SEC filing.",
    tag: "Market Intelligence",
    tagColor: "bg-purple-50 text-purple-700 border-purple-100",
  },
];

const buyingSignals = [
  { signal: "3 leadership changes in last 60 days", severity: "high", category: "Org Change", date: "2d ago", icon: AlertTriangle },
  { signal: "Job postings in Cloud Eng up 34% YoY", severity: "high", category: "Hiring Surge", date: "3d ago", icon: TrendingUp },
  { signal: "RFP issued for data pipeline tooling", severity: "high", category: "Active Procurement", date: "1w ago", icon: Zap },
  { signal: "Competitor contract expiring Q4 2025", severity: "medium", category: "Competitive Gap", date: "1w ago", icon: Clock },
  { signal: "Registered for AWS re:Invent 2025", severity: "medium", category: "Event Signal", date: "2w ago", icon: UserCheck },
  { signal: "VP Engineering added to LinkedIn connections", severity: "low", category: "Relationship", date: "3w ago", icon: Users },
];

const recommendations = [
  {
    title: "Schedule QBR with new CEO Sridhar Ramaswamy",
    description: "New CEO 6 months into tenure. High probability of strategy review before Q4 planning cycle. Leverage existing Scarpelli relationship.",
    priority: "high",
    action: "Book Meeting",
    effort: "Low",
    impact: "High",
  },
  {
    title: "Submit proposal for data pipeline RFP",
    description: "Procurement team issued RFP last week. Estimated $2.8M ARR opportunity. Proposal deadline Oct 15. Attach ROI case study.",
    priority: "high",
    action: "Start Proposal",
    effort: "Medium",
    impact: "High",
  },
  {
    title: "Send competitive displacement report",
    description: "Competitor contract expires Q4. Prepare TCO analysis and migration success stories from similar-sized accounts.",
    priority: "medium",
    action: "Send Report",
    effort: "Low",
    impact: "Medium",
  },
];

const confidence = {
  overall: 87,
  breakdown: [
    { label: "Company Data", score: 95, color: "bg-green-500" },
    { label: "Contact Quality", score: 82, color: "bg-blue-500" },
    { label: "Signal Freshness", score: 91, color: "bg-green-500" },
    { label: "Funding Data", score: 78, color: "bg-amber-500" },
    { label: "Tech Stack", score: 85, color: "bg-blue-500" },
  ],
};

const sources = [
  { name: "LinkedIn Sales Navigator", type: "Contacts", lastSync: "2h ago", records: 47, status: "live" },
  { name: "Crunchbase Pro", type: "Funding", lastSync: "1d ago", records: 12, status: "live" },
  { name: "ZoomInfo", type: "Contacts", lastSync: "5h ago", records: 23, status: "live" },
  { name: "G2 Crowd", type: "Reviews", lastSync: "3d ago", records: 8, status: "stale" },
  { name: "Glassdoor", type: "Culture", lastSync: "2d ago", records: 156, status: "live" },
  { name: "SEC EDGAR", type: "Financial", lastSync: "1w ago", records: 6, status: "stale" },
];

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({ title, icon: Icon, children, action, actionLabel }: {
  title: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  children: React.ReactNode;
  action?: () => void;
  actionLabel?: string;
}) {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
      <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          {Icon && <Icon size={15} className="text-[#596374]" />}
          <span className="text-[13px] font-semibold text-[#111827]">{title}</span>
        </div>
        {actionLabel && (
          <button
            onClick={action}
            className="text-[12px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors"
          >
            {actionLabel}
            <ChevronRight size={12} />
          </button>
        )}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function SignalBadge({ severity }: { severity: string }) {
  const styles: Record<string, string> = {
    high: "bg-red-50 text-red-700 border border-red-100",
    medium: "bg-amber-50 text-amber-700 border border-amber-100",
    low: "bg-gray-50 text-gray-600 border border-gray-100",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${styles[severity] || styles.low}`}>
      {severity}
    </span>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CompanyIntelligence() {
  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="intelligence" />

      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />

        {/* Scrollable content */}
        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto">

            {/* ── Page Header / Company Profile ─────────────────────────────── */}
            <div className="mb-6">
              {/* Breadcrumb */}
              <div className="flex items-center gap-1.5 text-[12px] text-[#596374] mb-3">
                <span>Intelligence</span>
                <ChevronRight size={12} />
                <span>Company</span>
                <ChevronRight size={12} />
                <span className="text-black font-medium">{company.name}</span>
              </div>

              {/* Company Identity Row */}
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  {/* Logo */}
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 shadow-sm">
                    <span className="text-white font-bold text-xl">{company.initials}</span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-[26px] font-bold text-black tracking-[-0.52px] leading-tight">
                        {company.name}
                      </h1>
                      <span className="text-[13px] text-[#596374] font-normal">{company.ticker} · {company.exchange}</span>
                      <span className="inline-flex items-center px-2 py-0.5 bg-green-50 text-green-700 border border-green-100 rounded-full text-[11px] font-semibold">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full mr-1.5" />
                        {company.engagementStage}
                      </span>
                    </div>
                    <p className="text-[14px] text-[#596374] mt-0.5">{company.tagline} · {company.industry}</p>

                    {/* Quick stats */}
                    <div className="flex items-center gap-5 mt-2.5 flex-wrap">
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <Globe size={12} />
                        <a href="#" className="hover:text-black transition-colors">{company.website}</a>
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <MapPin size={12} />
                        {company.headquarters}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <Users size={12} />
                        {company.employees} employees
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <Building2 size={12} />
                        Founded {company.founded}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <Clock size={12} />
                        Updated {company.lastUpdated}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button className="h-9 px-4 text-[13px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5">
                    <ExternalLink size={13} />
                    Open CRM
                  </button>
                  <button className="h-9 px-4 text-[13px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors flex items-center gap-1.5">
                    <Sparkles size={13} />
                    Run AI Brief
                  </button>
                </div>
              </div>

              {/* Key Metrics Strip */}
              <div className="grid grid-cols-4 gap-3 mt-5">
                {[
                  { label: "Market Cap", value: company.marketCap, sub: "+2.1% this week", up: true },
                  { label: "ARR", value: company.revenue, sub: "29% YoY growth", up: true },
                  { label: "Net Rev Retention", value: "128%", sub: "Best-in-class", up: true },
                  { label: "Account Owner", value: company.accountOwner, sub: "Last activity 3h ago", up: null },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_2px_rgba(0,0,0,0.02)] p-4"
                  >
                    <p className="text-[11px] font-medium text-[#596374] uppercase tracking-[0.55px]">{m.label}</p>
                    <p className="text-[20px] font-semibold text-black tracking-[-0.2px] mt-1">{m.value}</p>
                    {m.sub && (
                      <p className={`text-[12px] mt-0.5 flex items-center gap-1 ${m.up === true ? "text-[#16A34A]" : m.up === false ? "text-red-600" : "text-[#596374]"}`}>
                        {m.up === true && <TrendingUp size={11} />}
                        {m.up === false && <TrendingDown size={11} />}
                        {m.sub}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ── Two-column grid ───────────────────────────────────────────── */}
            <div className="grid grid-cols-12 gap-4">

              {/* ── LEFT COLUMN (col-span-8) ──────────────────────────── */}
              <div className="col-span-8 flex flex-col gap-4">

                {/* Company Overview */}
                <SectionCard title="Company Overview" icon={Building2}>
                  <p className="text-[13px] text-[#374151] leading-relaxed">{company.description}</p>
                  <div className="grid grid-cols-3 gap-3 mt-4">
                    {[
                      { label: "Industry", value: company.industry },
                      { label: "Stage", value: "Public (IPO 2020)" },
                      { label: "Fiscal Year End", value: "January 31" },
                      { label: "Customer Count", value: "9,100+" },
                      { label: "Fortune 500 Customers", value: "639" },
                      { label: "Regions", value: "Americas, EMEA, APAC" },
                    ].map((item) => (
                      <div key={item.label} className="bg-[#F9FAFB] rounded-lg p-3 border border-[#F3F4F6]">
                        <p className="text-[11px] font-medium text-[#596374] uppercase tracking-[0.44px]">{item.label}</p>
                        <p className="text-[13px] font-semibold text-black mt-0.5">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* AI Summary */}
                <div className="bg-gradient-to-br from-[#0F1117] to-[#1A2035] border border-[#2D3348] rounded-[12px] overflow-hidden shadow-[0px_2px_4px_rgba(0,0,0,0.08)]">
                  <div className="px-5 py-4 border-b border-[#1F2533] flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Sparkles size={15} className="text-indigo-400" />
                      <span className="text-[13px] font-semibold text-white">AI Summary</span>
                      <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-full font-medium">
                        GPT-4o · {aiSummary.generatedAt}
                      </span>
                    </div>
                    <button className="text-[12px] text-[#6B7280] hover:text-white flex items-center gap-1 transition-colors">
                      <RefreshCw size={11} />
                      Regenerate
                    </button>
                  </div>
                  <div className="p-5">
                    <p className="text-[14px] font-semibold text-white leading-snug mb-4">
                      {aiSummary.headline}
                    </p>
                    <ul className="space-y-2.5">
                      {aiSummary.points.map((point, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-[13px] text-[#9CA3AF] leading-relaxed">
                          <CheckCircle2 size={14} className="text-indigo-400 mt-0.5 shrink-0" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Technology Stack */}
                <SectionCard title="Technology Stack" icon={Cpu}>
                  <div className="grid grid-cols-2 gap-3">
                    {techStack.map((cat) => {
                      const Icon = cat.icon;
                      return (
                        <div key={cat.category} className="border border-[#F3F4F6] rounded-lg p-3 bg-[#FAFAFA]">
                          <div className="flex items-center gap-2 mb-2.5">
                            <Icon size={13} className="text-[#596374]" />
                            <span className="text-[11px] font-semibold text-[#374151] uppercase tracking-[0.44px]">
                              {cat.category}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {cat.tools.map((tool) => (
                              <span
                                key={tool}
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${cat.color}`}
                              >
                                {tool}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SectionCard>

                {/* Leadership */}
                <SectionCard title="Leadership" icon={Users} actionLabel="View All" action={() => {}}>
                  <div className="space-y-3">
                    {leadership.map((person) => (
                      <div
                        key={person.name}
                        className="flex items-center justify-between py-2.5 border-b border-[#F3F4F6] last:border-0"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-slate-400 to-slate-600 flex items-center justify-center shrink-0">
                            <span className="text-white text-[11px] font-bold">{person.initials}</span>
                          </div>
                          <div>
                            <p className="text-[13px] font-semibold text-black">{person.name}</p>
                            <p className="text-[12px] text-[#596374]">{person.title}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-[11px] text-[#9CA3AF]">Since {person.tenure}</span>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            person.signalType === "high"
                              ? "bg-red-50 text-red-700 border-red-100"
                              : person.signalType === "medium"
                              ? "bg-amber-50 text-amber-700 border-amber-100"
                              : "bg-gray-50 text-gray-600 border-gray-100"
                          }`}>
                            {person.signal}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* Funding History */}
                <SectionCard title="Funding History" icon={DollarSign}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12px]">
                      <thead>
                        <tr className="border-b border-[#F3F4F6]">
                          {["Date", "Round", "Amount", "Lead Investors", "Valuation", "Status"].map((h) => (
                            <th key={h} className="text-left pb-2.5 font-semibold text-[#596374] uppercase tracking-[0.44px] text-[11px] pr-4">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {funding.map((row, i) => (
                          <tr key={i} className="border-b border-[#F9FAFB] last:border-0 hover:bg-[#FAFAFA] transition-colors">
                            <td className="py-3 pr-4 text-[#596374] whitespace-nowrap">{row.date}</td>
                            <td className="py-3 pr-4 font-semibold text-black whitespace-nowrap">{row.round}</td>
                            <td className="py-3 pr-4 font-semibold text-black whitespace-nowrap">{row.amount}</td>
                            <td className="py-3 pr-4 text-[#374151] max-w-[200px]">{row.investors}</td>
                            <td className="py-3 pr-4 text-[#374151] whitespace-nowrap">{row.valuation}</td>
                            <td className="py-3">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                row.status === "Public"
                                  ? "bg-blue-50 text-blue-700 border-blue-100"
                                  : "bg-gray-50 text-gray-600 border-gray-100"
                              }`}>
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>

                {/* Hiring Trends */}
                <SectionCard title="Hiring Trends" icon={TrendingUp}>
                  <div className="flex items-center gap-4 mb-4">
                    <div>
                      <p className="text-[26px] font-semibold text-black tracking-[-0.52px]">289</p>
                      <p className="text-[12px] text-[#596374]">Active job postings</p>
                    </div>
                    <div className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-100 rounded-full">
                      <TrendingUp size={12} className="text-green-600" />
                      <span className="text-[12px] font-semibold text-green-700">+34% YoY</span>
                    </div>
                  </div>

                  {/* Bar chart */}
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hiringData} barSize={24}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                        <XAxis
                          dataKey="month"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "#9CA3AF" }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11, fill: "#9CA3AF" }}
                          width={28}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "white",
                            border: "1px solid #E5E7EB",
                            borderRadius: 8,
                            fontSize: 12,
                            boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                          }}
                          cursor={{ fill: "#F9FAFB" }}
                        />
                        <Bar dataKey="count" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Top roles */}
                  <div className="mt-4 space-y-2">
                    <p className="text-[11px] font-semibold text-[#596374] uppercase tracking-[0.44px] mb-2.5">
                      Most Active Roles
                    </p>
                    {topRoles.map((role) => (
                      <div key={role.title} className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-[12px] text-[#374151] font-medium truncate">{role.title}</span>
                          <span className="text-[10px] text-[#9CA3AF] bg-[#F3F4F6] px-1.5 py-0.5 rounded shrink-0">{role.dept}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[12px] font-semibold text-black">{role.count}</span>
                          {role.trend === "up" && <TrendingUp size={11} className="text-green-500" />}
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* News Feed */}
                <SectionCard title="News Feed" icon={Newspaper} actionLabel="View All" action={() => {}}>
                  <div className="space-y-4">
                    {news.map((item, i) => (
                      <div key={i} className="flex gap-3 pb-4 border-b border-[#F3F4F6] last:border-0 last:pb-0">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${item.tagColor}`}>
                              {item.tag}
                            </span>
                            <span className="text-[11px] text-[#9CA3AF]">{item.source} · {item.date}</span>
                          </div>
                          <p className="text-[13px] font-semibold text-black leading-snug mb-1">{item.title}</p>
                          <p className="text-[12px] text-[#596374] leading-relaxed">{item.summary}</p>
                        </div>
                        <button className="text-[#9CA3AF] hover:text-black transition-colors shrink-0 mt-0.5">
                          <ArrowUpRight size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* Buying Signals */}
                <SectionCard title="Buying Signals" icon={Zap}>
                  <div className="space-y-2.5">
                    {buyingSignals.map((sig, i) => {
                      const Icon = sig.icon;
                      return (
                        <div
                          key={i}
                          className="flex items-center justify-between p-3 border border-[#F3F4F6] rounded-lg bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB] transition-all"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              sig.severity === "high"
                                ? "bg-red-50"
                                : sig.severity === "medium"
                                ? "bg-amber-50"
                                : "bg-gray-50"
                            }`}>
                              <Icon size={14} className={
                                sig.severity === "high"
                                  ? "text-red-500"
                                  : sig.severity === "medium"
                                  ? "text-amber-500"
                                  : "text-gray-400"
                              } />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-black truncate">{sig.signal}</p>
                              <p className="text-[11px] text-[#596374]">{sig.category}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0 ml-3">
                            <span className="text-[11px] text-[#9CA3AF] whitespace-nowrap">{sig.date}</span>
                            <SignalBadge severity={sig.severity} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SectionCard>
              </div>

              {/* ── RIGHT COLUMN (col-span-4) ─────────────────────────── */}
              <div className="col-span-4 flex flex-col gap-4">

                {/* Confidence Score */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center gap-2.5">
                    <Star size={15} className="text-[#596374]" />
                    <span className="text-[13px] font-semibold text-[#111827]">Confidence Score</span>
                  </div>
                  <div className="p-5">
                    {/* Circle score */}
                    <div className="flex items-center justify-center mb-5">
                      <div className="relative w-24 h-24">
                        <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96">
                          <circle cx="48" cy="48" r="40" fill="none" stroke="#F3F4F6" strokeWidth="8" />
                          <circle
                            cx="48"
                            cy="48"
                            r="40"
                            fill="none"
                            stroke="#3B82F6"
                            strokeWidth="8"
                            strokeDasharray={`${2 * Math.PI * 40 * (confidence.overall / 100)} ${2 * Math.PI * 40}`}
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-[22px] font-bold text-black leading-none">{confidence.overall}%</span>
                          <span className="text-[10px] text-[#596374] font-medium mt-0.5">score</span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {confidence.breakdown.map((item) => (
                        <div key={item.label}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[12px] text-[#374151]">{item.label}</span>
                            <span className="text-[12px] font-semibold text-black">{item.score}%</span>
                          </div>
                          <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div
                              className={`h-full ${item.color} rounded-full transition-all`}
                              style={{ width: `${item.score}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* AI Recommendations */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Sparkles size={15} className="text-[#596374]" />
                      <span className="text-[13px] font-semibold text-[#111827]">AI Recommendations</span>
                    </div>
                    <span className="text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded-full font-semibold">
                      {recommendations.length} actions
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    {recommendations.map((rec, i) => (
                      <div
                        key={i}
                        className="border border-[#F3F4F6] rounded-lg p-3.5 bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB] transition-all"
                      >
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <p className="text-[12px] font-semibold text-black leading-snug">{rec.title}</p>
                          <span className={`inline-flex shrink-0 items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                            rec.priority === "high"
                              ? "bg-red-50 text-red-700 border-red-100"
                              : "bg-amber-50 text-amber-700 border-amber-100"
                          }`}>
                            {rec.priority}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#596374] leading-relaxed mb-2.5">{rec.description}</p>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2 text-[10px] text-[#9CA3AF]">
                            <span>Effort: <span className="font-medium text-[#596374]">{rec.effort}</span></span>
                            <span>·</span>
                            <span>Impact: <span className="font-medium text-[#596374]">{rec.impact}</span></span>
                          </div>
                          <button className="text-[11px] font-semibold text-black hover:text-blue-600 flex items-center gap-1 transition-colors">
                            {rec.action}
                            <ChevronRight size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sources Panel */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Link2 size={15} className="text-[#596374]" />
                      <span className="text-[13px] font-semibold text-[#111827]">Sources</span>
                    </div>
                    <button className="text-[12px] font-medium text-[#596374] hover:text-black flex items-center gap-1 transition-colors">
                      <RefreshCw size={11} />
                      Sync All
                    </button>
                  </div>
                  <div className="p-4 space-y-2">
                    {sources.map((src) => (
                      <div
                        key={src.name}
                        className="flex items-center justify-between py-2 border-b border-[#F9FAFB] last:border-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-2 h-2 rounded-full shrink-0 ${src.status === "live" ? "bg-green-500" : "bg-amber-400"}`} />
                          <div className="min-w-0">
                            <p className="text-[12px] font-medium text-black truncate">{src.name}</p>
                            <p className="text-[10px] text-[#9CA3AF]">{src.type} · {src.records} records</p>
                          </div>
                        </div>
                        <span className="text-[10px] text-[#9CA3AF] whitespace-nowrap shrink-0 ml-2">
                          {src.lastSync}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="px-4 pb-4">
                    <button className="w-full h-8 border border-dashed border-[#E5E7EB] rounded-lg text-[12px] text-[#596374] hover:text-black hover:border-[#D1D5DB] transition-colors flex items-center justify-center gap-1.5">
                      <BarChart3 size={12} />
                      Connect new data source
                    </button>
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
