import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { apiRequest } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";
import { WhyButton } from "@/components/ai/WhyExplainer";
import {
  Building2,
  Globe,
  Users,
  MapPin,
  TrendingUp,
  ChevronRight,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Zap,
  Cpu,
  RefreshCw,
  Link2,
  Newspaper,
  DollarSign,
  Star,
  ArrowUpRight,
  Database,
  Plus,
  X,
  type LucideIcon,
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

// ─── Api types (mirror the GET /companies/{id}/profile response) ────────────

type FactEvidence = {
  id: string;
  sourceType: string;
  sourceName: string | null;
  sourceUrl: string | null;
  content: string | null;
  reliabilityScore?: number | null;
};

type Fact = {
  id: string;
  category: string;
  label: string;
  value: string;
  reviewState: string;
  verificationStatus: string;
  confidenceScore?: number | null;
  modificationReason?: string | null;
  evidence?: FactEvidence[];
};

type Company = {
  id: string;
  name: string;
  domain?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  industry?: string | null;
  employeeCount?: number | null;
  annualRevenue?: string | null;
  foundedYear?: number | null;
  headquarters?: string | null;
  website?: string | null;
  healthScore?: number | null;
};

type DecisionMaker = {
  id: string;
  name: string;
  jobTitle: string | null;
  department: string | null;
  seniority: string | null;
  influenceScore: number | null;
  relationshipStrength: number | null;
};

type FundingRow = {
  date: string;
  round: string;
  amount: string;
  investors: string;
  valuation: string;
  status: string;
};

type HiringRole = { title: string; count: number; dept: string; trend: string };
type BuyingSignal = {
  id: string;
  signal: string;
  severity: "high" | "medium" | "low";
  category: string;
  date: string;
};
type NewsItem = {
  id: string;
  title: string;
  source: string;
  date: string;
  summary: string;
  tag: string;
};
type ConfidenceItem = { label: string; score: number };

type Profile = {
  company: Company;
  healthScore: { overall: number; factors: Record<string, number> };
  techStack: string[];
  decisionMakers: DecisionMaker[];
  fundingHistory: FundingRow[];
  hiring: { activePostings: number | null; yoyGrowth: number | null; roles: HiringRole[] };
  buyingSignals: BuyingSignal[];
  news: NewsItem[];
  aiSummary: { headline: string; points: string[]; generatedAt: string };
  confidence: { overall: number; breakdown: ConfidenceItem[] };
  facts: Fact[];
};

type ProfileResponse = { data: Profile };

const COMPANY_ID = "acme-snowflake"; // seeded company id (lib/db/src/seed.ts)

type FactFormFields = {
  label: string;
  value: string;
  category: string;
  sourceName: string;
  sourceUrl: string;
  content: string;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionCard({
  title,
  icon: Icon,
  children,
  actionLabel,
  onAction,
}: {
  title: string;
  icon?: LucideIcon;
  children: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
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
            onClick={onAction}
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
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${styles[severity] || styles.low}`}
    >
      {severity}
    </span>
  );
}

function ReviewBadge({ state }: { state: string }) {
  const styles: Record<string, string> = {
    approved: "bg-green-50 text-green-700 border-green-100",
    validated: "bg-blue-50 text-blue-700 border-blue-100",
    discovered: "bg-amber-50 text-amber-700 border-amber-100",
    archived: "bg-gray-50 text-gray-500 border-gray-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${styles[state] || styles.discovered}`}
    >
      {state}
    </span>
  );
}

function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse bg-[#EEF0F2] rounded ${className}`} />;
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="border border-dashed border-[#E5E7EB] rounded-lg p-5 text-center">
      <p className="text-[12px] text-[#9CA3AF]">{label}</p>
    </div>
  );
}

function ConfidenceCircle({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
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
          strokeDasharray={`${2 * Math.PI * 40 * (clamped / 100)} ${2 * Math.PI * 40}`}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[22px] font-bold text-black leading-none">{clamped}%</span>
        <span className="text-[10px] text-[#596374] font-medium mt-0.5">health</span>
      </div>
    </div>
  );
}

function AddFactForm({
  onCancel,
  onSubmit,
  pending,
}: {
  onCancel: () => void;
  onSubmit: (fields: FactFormFields) => void;
  pending: boolean;
}) {
  const [fields, setFields] = useState<FactFormFields>({
    label: "",
    value: "",
    category: "ai_detected",
    sourceName: "",
    sourceUrl: "",
    content: "",
  });
  const set = (k: keyof FactFormFields, v: string) =>
    setFields((f) => ({ ...f, [k]: v }));

  return (
    <div className="border border-[#F3F4F6] rounded-lg bg-[#FAFAFA] p-4 space-y-3 mb-4">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-semibold text-[#111827]">Submit a new fact</p>
        <button onClick={onCancel} className="text-[#9CA3AF] hover:text-black transition-colors">
          <X size={14} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <input
          value={fields.label}
          onChange={(e) => set("label", e.target.value)}
          placeholder="Label (e.g. Annual Recurring Revenue)"
          className="col-span-2 h-9 px-3 text-[12px] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-1 focus:ring-black"
        />
        <input
          value={fields.value}
          onChange={(e) => set("value", e.target.value)}
          placeholder="Value (e.g. $1,200,000,000)"
          className="col-span-2 h-9 px-3 text-[12px] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-1 focus:ring-black"
        />
        <input
          value={fields.category}
          onChange={(e) => set("category", e.target.value)}
          placeholder="Category (e.g. funding_round, hiring_activity)"
          className="col-span-2 h-9 px-3 text-[12px] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-1 focus:ring-black"
        />
        <input
          value={fields.sourceName}
          onChange={(e) => set("sourceName", e.target.value)}
          placeholder="Source name (e.g. Crunchbase)"
          className="h-9 px-3 text-[12px] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-1 focus:ring-black"
        />
        <input
          value={fields.sourceUrl}
          onChange={(e) => set("sourceUrl", e.target.value)}
          placeholder="Source URL (optional)"
          className="h-9 px-3 text-[12px] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-1 focus:ring-black"
        />
        <input
          value={fields.content}
          onChange={(e) => set("content", e.target.value)}
          placeholder="Evidence excerpt (optional)"
          className="col-span-2 h-9 px-3 text-[12px] border border-[#E5E7EB] rounded-lg focus:outline-none focus:ring-1 focus:ring-black"
        />
      </div>
      <div className="flex justify-end gap-2">
        <button
          onClick={() => onSubmit(fields)}
          disabled={pending || !fields.label.trim() || !fields.value.trim()}
          className="h-8 px-3 text-[12px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {pending ? "Submitting…" : "Submit for review"}
        </button>
      </div>
    </div>
  );
}

function RepositoryPanel({
  facts,
  submittingId,
  onApprove,
  onReject,
  onAdd,
  addPending,
}: {
  facts: Fact[];
  submittingId: string | null;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onAdd: (fields: FactFormFields) => void;
  addPending: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
      <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Database size={15} className="text-[#596374]" />
          <span className="text-[13px] font-semibold text-[#111827]">Knowledge Repository</span>
          <span className="text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-100 px-2 py-0.5 rounded-full font-semibold">
            {facts.length} facts
          </span>
        </div>
        <button
          onClick={() => setOpen((o) => !o)}
          className="h-7 px-3 text-[12px] font-semibold text-black border border-[#E5E7EB] rounded-lg hover:bg-[#F9FAFB] transition-colors flex items-center gap-1"
        >
          <Plus size={12} />
          Add Fact
        </button>
      </div>
      <div className="p-5">
        {open && (
          <AddFactForm
            pending={addPending}
            onCancel={() => setOpen(false)}
            onSubmit={(f) => {
              onAdd(f);
              setOpen(false);
            }}
          />
        )}
        {facts.length === 0 ? (
          <EmptyState label="No knowledge facts yet. Add one to begin building the repository." />
        ) : (
          <div className="space-y-2.5">
            {facts.map((f) => {
              const sources = (f.evidence || [])
                .map((e) => e.sourceName)
                .filter(Boolean)
                .join(", ");
              return (
                <div key={f.id} className="border border-[#F3F4F6] rounded-lg p-3 bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB] transition-all">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-white border-[#E5E7EB] text-[#596374]">
                          {f.category}
                        </span>
                        <ReviewBadge state={f.reviewState} />
                        {typeof f.confidenceScore === "number" && (
                          <span className="text-[10px] text-[#9CA3AF]">
                            {Math.round(f.confidenceScore * 100)}% conf
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] font-semibold text-black leading-snug">{f.label}</p>
                      <p className="text-[12px] text-[#596374] mt-0.5">{f.value}</p>
                      {sources && (
                        <p className="flex items-center gap-1 text-[10px] text-[#9CA3AF] mt-1.5">
                          <Link2 size={10} /> {sources}
                        </p>
                      )}
                    </div>
                    {f.reviewState === "discovered" && (
                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          onClick={() => onApprove(f.id)}
                          disabled={submittingId === f.id}
                          className="h-6 px-2.5 text-[10px] font-semibold text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => onReject(f.id)}
                          disabled={submittingId === f.id}
                          className="h-6 px-2.5 text-[10px] font-semibold text-red-700 border border-red-200 rounded-md hover:bg-red-50 transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CompanyIntelligence() {
  const queryClient = useQueryClient();
  const profileKey = [`/api/companies/${COMPANY_ID}/profile`];

  const profileQuery = useQuery<ProfileResponse, Error>({ queryKey: profileKey });
  const profile = profileQuery.data?.data;

  const createMutation = useMutation({
    mutationFn: async (fields: FactFormFields) => {
      await apiRequest("POST", `/api/knowledge/facts`, {
        fact: {
          subjectType: "company",
          subjectId: COMPANY_ID,
          category: fields.category.trim() || "ai_detected",
          label: fields.label.trim(),
          value: fields.value.trim(),
          confidenceScore: 0.7,
        },
        evidence: fields.sourceName.trim()
          ? [
              {
                sourceType: "user_input",
                sourceName: fields.sourceName.trim(),
                sourceUrl: fields.sourceUrl.trim() || undefined,
                content: fields.content.trim() || undefined,
              },
            ]
          : [],
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKey });
      toast({ title: "Fact submitted", description: "Awaiting review (FR-KR-03)." });
    },
    onError: (e: Error) =>
      toast({ title: "Submit failed", description: e.message, variant: "destructive" }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/knowledge/facts/${id}/approve`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKey });
      toast({ title: "Fact approved", description: "Added to the verified Knowledge Repository." });
    },
    onError: (e: Error) =>
      toast({ title: "Approval failed", description: e.message, variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiRequest("POST", `/api/knowledge/facts/${id}/reject`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKey });
      toast({ title: "Fact rejected", description: "Archived with the rejection reason (never deleted)." });
    },
    onError: (e: Error) =>
      toast({ title: "Rejection failed", description: e.message, variant: "destructive" }),
  });

  const submittingId =
    (approveMutation.isPending || rejectMutation.isPending)
      ? (approveMutation.variables as string) || null
      : null;

  const handleReject = (id: string) => {
    const reason = window.prompt("Reason for rejecting this fact (it will be archived):");
    if (reason === null) return;
    rejectMutation.mutate({ id, reason: reason.trim() || "Rejected by reviewer" });
  };

  // ── Loading / Error states (SRS §15) ─────────────────────────────────────
  if (!profile) {
    return (
      <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
        <Sidebar activePage="intelligence" />
        <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
          <Header />
          <main className="flex-1 overflow-y-auto">
            <div className="p-6 max-w-[1400px] mx-auto">
              {profileQuery.isError ? (
                <div className="bg-white border border-[#FFE4E6] rounded-[12px] p-6">
                  <div className="flex items-center gap-2 text-red-600 mb-2">
                    <AlertTriangle size={16} />
                    <span className="text-[14px] font-semibold">Failed to load company intelligence</span>
                  </div>
                  <p className="text-[13px] text-[#596374]">
                    {profileQuery.error?.message ||
                      "Could not reach the intelligence API. Is the api-server running on port 5000?"}
                  </p>
                  <button
                    onClick={() => profileQuery.refetch()}
                    className="mt-4 h-9 px-4 text-[13px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors flex items-center gap-1.5"
                  >
                    <RefreshCw size={13} /> Retry
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-4">
                    <Skeleton className="w-14 h-14 rounded-xl" />
                    <div className="space-y-2">
                      <Skeleton className="h-6 w-48" />
                      <Skeleton className="h-3 w-64" />
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    {[0, 1, 2, 3].map((n) => (
                      <Skeleton key={n} className="h-24 rounded-[12px]" />
                    ))}
                  </div>
                  <div className="grid grid-cols-12 gap-4">
                    <div className="col-span-8 space-y-4">
                      <Skeleton className="h-40 rounded-[12px]" />
                      <Skeleton className="h-40 rounded-[12px]" />
                      <Skeleton className="h-40 rounded-[12px]" />
                    </div>
                    <div className="col-span-4 space-y-4">
                      <Skeleton className="h-72 rounded-[12px]" />
                      <Skeleton className="h-40 rounded-[12px]" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    );
  }

  const { company } = profile;
  const health = Math.round(profile.healthScore.overall);
  const hiringChart = profile.hiring.roles.map((r) => ({ name: r.title, count: r.count }));

  const metricCards = [
    { label: "Health Score", value: `${health}`, sub: "computed · FR-CI-02", up: true },
    {
      label: "Employees",
      value: company.employeeCount ? `${company.employeeCount.toLocaleString()}+` : "—",
      sub: company.headquarters || "·",
      up: null,
    },
    {
      label: "Founded",
      value: company.foundedYear ? String(company.foundedYear) : "—",
      sub: company.industry || "·",
      up: null,
    },
    {
      label: "Revenue (ARR)",
      value: company.annualRevenue || "—",
      sub: "latest annual figure",
      up: true,
    },
  ];

  const highSignals = profile.buyingSignals.filter((s) => s.severity === "high");

  return (
    <div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
      <Sidebar activePage="intelligence" />

      <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
        <Header />

        <main className="flex-1 overflow-y-auto">
          <div className="p-6 max-w-[1400px] mx-auto">

            {/* ── Page Header / Company Profile ─────────────────────────────── */}
            <div className="mb-6">
              <div className="flex items-center gap-1.5 text-[12px] text-[#596374] mb-3">
                <span>Intelligence</span>
                <ChevronRight size={12} />
                <span>Company</span>
                <ChevronRight size={12} />
                <span className="text-black font-medium">{company.name}</span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 shadow-sm">
                    <span className="text-white font-bold text-xl">
                      {company.name
                        .split(" ")
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h1 className="text-[26px] font-bold text-black tracking-[-0.52px] leading-tight">
                        {company.name}
                      </h1>
                      <span className="text-[13px] text-[#596374] font-normal">
                        {company.domain}
                      </span>
                    </div>
                    <p className="text-[14px] text-[#596374] mt-0.5">{company.industry}</p>

                    <div className="flex items-center gap-5 mt-2.5 flex-wrap">
                      {company.website && (
                        <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                          <Globe size={12} />
                          <a href={company.website} target="_blank" rel="noreferrer" className="hover:text-black transition-colors">
                            {company.website.replace(/^https?:\/\//, "")}
                          </a>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <MapPin size={12} />
                        {company.headquarters || "—"}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-[#596374]">
                        <Clock size={12} />
                        Updated {profile.aiSummary.generatedAt ? "just now" : "recently"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => profileQuery.refetch()}
                    className="h-9 px-4 text-[13px] font-medium text-[#374151] border border-[#E5E7EB] rounded-lg bg-white hover:bg-[#F9FAFB] transition-colors flex items-center gap-1.5"
                  >
                    <RefreshCw size={13} />
                    Refresh
                  </button>
                  <button className="h-9 px-4 text-[13px] font-semibold text-white bg-black rounded-lg hover:bg-[#1F2937] transition-colors flex items-center gap-1.5">
                    <Sparkles size={13} />
                    Run AI Brief
                  </button>
                </div>
              </div>

              {/* Key Metrics Strip */}
              <div className="grid grid-cols-4 gap-3 mt-5">
                {metricCards.map((m) => (
                  <div
                    key={m.label}
                    className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_2px_rgba(0,0,0,0.02)] p-4"
                  >
                    <p className="text-[11px] font-medium text-[#596374] uppercase tracking-[0.55px]">{m.label}</p>
                    <p className="text-[20px] font-semibold text-black tracking-[-0.2px] mt-1 truncate">{m.value}</p>
                    {m.sub && (
                      <p className={`text-[12px] mt-0.5 flex items-center gap-1 ${m.up === true ? "text-[#16A34A]" : "text-[#596374]"}`}>
                        {m.up === true && <TrendingUp size={11} />}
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

                <SectionCard title="Company Overview" icon={Building2}>
                  <p className="text-[13px] text-[#374151] leading-relaxed">
                    {company.description || "No firmographic description recorded yet."}
                  </p>
                  <div className="grid grid-cols-3 gap-3 mt-4">
                    {[
                      { label: "Industry", value: company.industry || "—" },
                      { label: "Founded", value: company.foundedYear ? String(company.foundedYear) : "—" },
                      { label: "Headquarters", value: company.headquarters || "—" },
                      { label: "Employees", value: company.employeeCount ? `${company.employeeCount.toLocaleString()}+` : "—" },
                      { label: "Revenue", value: company.annualRevenue || "—" },
                      { label: "Domain", value: company.domain || "—" },
                    ].map((item) => (
                      <div key={item.label} className="bg-[#F9FAFB] rounded-lg p-3 border border-[#F3F4F6]">
                        <p className="text-[11px] font-medium text-[#596374] uppercase tracking-[0.44px]">{item.label}</p>
                        <p className="text-[13px] font-semibold text-black mt-0.5 break-words">{item.value}</p>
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
                    </div>
                    <WhyButton targetType="company_intelligence" targetId={COMPANY_ID} label="Why?" size="xs" />
                  </div>
                  <div className="p-5">
                    <p className="text-[14px] font-semibold text-white leading-snug mb-4">{profile.aiSummary.headline}</p>
                    <ul className="space-y-2.5">
                      {profile.aiSummary.points.map((point, i) => (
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
                  {profile.techStack.length === 0 ? (
                    <EmptyState label="No technology stack detected yet" />
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.techStack.map((tool) => (
                        <span
                          key={tool}
                          className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border bg-[#FAFAFA] border-[#F3F4F6] text-[#374151]"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  )}
                </SectionCard>

                {/* Leadership */}
                <SectionCard title="Leadership" icon={Users}>
                  {profile.decisionMakers.length === 0 ? (
                    <EmptyState label="No decision-makers mapped yet" />
                  ) : (
                    <div className="space-y-3">
                      {profile.decisionMakers.map((person) => (
                        <div
                          key={person.id}
                          className="flex items-center justify-between py-2.5 border-b border-[#F3F4F6] last:border-0"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-400 to-blue-600 flex items-center justify-center shrink-0">
                              <span className="text-white text-[11px] font-bold">
                                {person.name
                                  .split(" ")
                                  .map((w) => w[0])
                                  .slice(0, 2)
                                  .join("")}
                              </span>
                            </div>
                            <div>
                              <p className="text-[13px] font-semibold text-black">{person.name}</p>
                              <p className="text-[12px] text-[#596374]">{person.jobTitle || person.seniority || "—"}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            {person.department && (
                              <span className="text-[11px] text-[#9CA3AF]">{person.department}</span>
                            )}
                            {typeof person.influenceScore === "number" && (
                              <span className="text-[11px] font-semibold text-black">
                                {Math.round(person.influenceScore)} inf
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                {/* Funding History */}
                <SectionCard title="Funding History" icon={DollarSign}>
                  {profile.fundingHistory.length === 0 ? (
                    <EmptyState label="No funding history recorded yet" />
                  ) : (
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
                          {profile.fundingHistory.map((row, i) => (
                            <tr key={i} className="border-b border-[#F9FAFB] last:border-0 hover:bg-[#FAFAFA] transition-colors">
                              <td className="py-3 pr-4 text-[#596374] whitespace-nowrap">{row.date}</td>
                              <td className="py-3 pr-4 font-semibold text-black whitespace-nowrap">{row.round}</td>
                              <td className="py-3 pr-4 font-semibold text-black whitespace-nowrap">{row.amount}</td>
                              <td className="py-3 pr-4 text-[#374151] max-w-[200px]">{row.investors}</td>
                              <td className="py-3 pr-4 text-[#374151] whitespace-nowrap">{row.valuation}</td>
                              <td className="py-3">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-gray-50 text-gray-600 border-gray-100">
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </SectionCard>

                {/* Hiring Trends */}
                <SectionCard title="Hiring Trends" icon={TrendingUp}>
                  <div className="flex items-center gap-4 mb-4">
                    <div>
                      <p className="text-[26px] font-semibold text-black tracking-[-0.52px]">
                        {profile.hiring.activePostings ?? "—"}
                      </p>
                      <p className="text-[12px] text-[#596374]">Active job postings</p>
                    </div>
                    {typeof profile.hiring.yoyGrowth === "number" && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-green-50 border border-green-100 rounded-full">
                        <TrendingUp size={12} className="text-green-600" />
                        <span className="text-[12px] font-semibold text-green-700">
                          +{profile.hiring.yoyGrowth}% YoY
                        </span>
                      </div>
                    )}
                  </div>

                  {profile.hiring.roles.length > 0 ? (
                    <>
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={hiringChart} barSize={24}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                            <XAxis
                              dataKey="name"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 10, fill: "#9CA3AF" }}
                            />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#9CA3AF" }} width={28} />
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

                      <div className="mt-4 space-y-2">
                        <p className="text-[11px] font-semibold text-[#596374] uppercase tracking-[0.44px] mb-2.5">
                          Most Active Roles
                        </p>
                        {profile.hiring.roles.map((role) => (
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
                    </>
                  ) : (
                    <EmptyState label="No hiring data captured yet" />
                  )}
                </SectionCard>

                {/* News Feed */}
                <SectionCard title="News Feed" icon={Newspaper}>
                  {profile.news.length === 0 ? (
                    <EmptyState label="No news or timeline events yet" />
                  ) : (
                    <div className="space-y-4">
                      {profile.news.map((item, i) => (
                        <div key={item.id || i} className="flex gap-3 pb-4 border-b border-[#F3F4F6] last:border-0 last:pb-0">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-blue-50 text-blue-700 border-blue-100">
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
                  )}
                </SectionCard>

                {/* Buying Signals */}
                <SectionCard title="Buying Signals" icon={Zap}>
                  {profile.buyingSignals.length === 0 ? (
                    <EmptyState label="No buying signals detected yet" />
                  ) : (
                    <div className="space-y-2.5">
                      {profile.buyingSignals.map((sig, i) => {
                        const Icon = sig.severity === "high" ? AlertTriangle : sig.severity === "medium" ? Clock : Users;
                        return (
                          <div
                            key={sig.id || i}
                            className="flex items-center justify-between p-3 border border-[#F3F4F6] rounded-lg bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB] transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                sig.severity === "high" ? "bg-red-50" : sig.severity === "medium" ? "bg-amber-50" : "bg-gray-50"
                              }`}>
                                <Icon
                                  size={14}
                                  className={sig.severity === "high" ? "text-red-500" : sig.severity === "medium" ? "text-amber-500" : "text-gray-400"}
                                />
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
                  )}
                </SectionCard>

                {/* Knowledge Repository */}
                <RepositoryPanel
                  facts={profile.facts}
                  submittingId={submittingId}
                  onApprove={(id) => approveMutation.mutate(id)}
                  onReject={handleReject}
                  onAdd={(fields) => createMutation.mutate(fields)}
                  addPending={createMutation.isPending}
                />
              </div>

              {/* ── RIGHT COLUMN (col-span-4) ─────────────────────────── */}
              <div className="col-span-4 flex flex-col gap-4">

                {/* Company Health Score */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center gap-2.5">
                    <Star size={15} className="text-[#596374]" />
                    <span className="text-[13px] font-semibold text-[#111827]">Company Health</span>
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-center mb-5">
                      <ConfidenceCircle value={health} />
                    </div>
                    <div className="space-y-3">
                      {profile.confidence.breakdown.map((item) => (
                        <div key={item.label}>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[12px] text-[#374151]">{item.label}</span>
                            <span className="text-[12px] font-semibold text-black">{item.score}%</span>
                          </div>
                          <div className="h-1.5 bg-[#F3F4F6] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded-full transition-all"
                              style={{ width: `${Math.max(0, Math.min(100, item.score))}%` }}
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
                      <span className="text-[13px] font-semibold text-[#111827]">Next Best Actions</span>
                    </div>
                  </div>
                  <div className="p-4 space-y-3">
                    {highSignals.length === 0 ? (
                      <EmptyState label="No actionable signals yet" />
                    ) : (
                      highSignals.map((sig, i) => (
                        <div
                          key={sig.id || i}
                          className="border border-[#F3F4F6] rounded-lg p-3.5 bg-[#FAFAFA] hover:bg-white hover:border-[#E5E7EB] transition-all"
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <p className="text-[12px] font-semibold text-black leading-snug">{sig.signal}</p>
                            <span className="inline-flex shrink-0 items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase border bg-red-50 text-red-700 border-red-100">
                              {sig.severity}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#596374] leading-relaxed">
                            {sig.category} signal · {sig.date}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Sources Panel */}
                <div className="bg-white border border-[#E5E7EB] rounded-[12px] shadow-[0px_2px_4px_0px_rgba(0,0,0,0.02)] overflow-hidden">
                  <div className="bg-[#FAFAFA] border-b border-[#E5E7EB] px-5 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Link2 size={15} className="text-[#596374]" />
                      <span className="text-[13px] font-semibold text-[#111827]">Sources</span>
                    </div>
                  </div>
                  <div className="p-4">
                    {profile.facts.flatMap((f) => f.evidence || []).length === 0 ? (
                      <EmptyState label="No evidence sources attached yet" />
                    ) : (
                      <div className="space-y-2">
                        {Array.from(
                          new Map(
                            profile.facts
                              .flatMap((f) => f.evidence || [])
                              .map((e) => [e.sourceName || e.sourceType, e]),
                          ).values(),
                        )
                          .slice(0, 8)
                          .map((e) => (
                            <div key={e.id} className="flex items-center justify-between py-2 border-b border-[#F9FAFB] last:border-0">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-2 h-2 rounded-full shrink-0 bg-green-500" />
                                <div className="min-w-0">
                                  <p className="text-[12px] font-medium text-black truncate">{e.sourceName || e.sourceType}</p>
                                  <p className="text-[10px] text-[#9CA3AF]">{e.sourceType}</p>
                                </div>
                              </div>
                              <span className="text-[10px] text-[#9CA3AF] whitespace-nowrap shrink-0 ml-2">
                                {typeof e.reliabilityScore === "number" ? `${Math.round(e.reliabilityScore * 100)}% rel` : "—"}
                              </span>
                            </div>
                          ))}
                      </div>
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