/**
 * Why? — shared Explainable AI component (PRD §10.10, SRS §5.10 FR-XAI-01)
 *
 * One reusable button + dialog that resolves the explanation payload for ANY
 * AI-generated object (research finding, executive summary, insight, buying
 * signal) via GET /explain/:targetType/:targetId. Every page renders the same
 * "Why?" story: what was decided, why, with which evidence, confidence, and
 * which contributing agents. No recommendation is ever surfaced without it.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HelpCircle, Loader2, CheckCircle2, Bot, FileText, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export interface ExplanationAgent {
  key: string;
  name: string;
  role: string;
}

export interface ExplanationEvidence {
  id: string;
  sourceName: string | null;
  content: string | null;
}

export interface ExplanationPayload {
  targetType: string;
  targetId: string;
  title: string;
  rationale: string;
  confidence: { score: number; description: string };
  evidence: ExplanationEvidence[];
  agents: ExplanationAgent[];
  generatedAt: string;
}

export function WhyButton({
  targetType,
  targetId,
  label = "Why?",
  size = "sm",
  className = "",
}: {
  targetType: string;
  targetId: string;
  label?: string;
  size?: "sm" | "xs";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1 font-medium rounded-md bg-indigo-50 text-indigo-600 border border-indigo-100 hover:bg-indigo-100 transition-colors ${
          size === "sm" ? "h-7 px-2.5 text-[11px]" : "h-6 px-2 text-[10px]"
        } ${className}`}
      >
        <HelpCircle size={11} />
        {label}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl bg-[#0F1117] border-[#2D3348] text-white p-0 overflow-hidden">
          <WhyDialogBody targetType={targetType} targetId={targetId} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function WhyDialogBody({ targetType, targetId }: { targetType: string; targetId: string }) {
  const payloadQuery = useQuery<{ data: ExplanationPayload }, Error>({
    queryKey: ["/api/explain", targetType, targetId],
    enabled: true,
  });

  if (payloadQuery.isLoading) {
    return (
      <div className="flex items-center justify-center gap-2 h-40 text-[#9CA3AF]">
        <Loader2 size={16} className="animate-spin text-indigo-400" />
        <span className="text-[12px]">Resolving explanation…</span>
      </div>
    );
  }

  if (payloadQuery.isError || !payloadQuery.data?.data) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 h-40 text-center px-6">
        <FileText size={18} className="text-[#6B7280]" />
        <p className="text-[13px] text-[#9CA3AF] max-w-[320px]">
          No explanation payload was recorded for this object. Every AI-generated
          recommendation carries one at generation time (FR-XAI-01).
        </p>
      </div>
    );
  }

  const p = payloadQuery.data.data;
  const confidencePct = Math.round((p.confidence?.score ?? 0) * 100);
  const confidenceColor = confidencePct >= 80 ? "#16A34A" : confidencePct >= 60 ? "#F59E0B" : "#EF4444";

  return (
    <>
      <DialogHeader className="px-5 pt-4 pb-3 border-b border-[#1F2533]">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shrink-0 mt-0.5">
            <Bot size={15} className="text-indigo-400" />
          </div>
          <div className="flex-1 min-w-0 pr-6">
            <DialogTitle className="text-[14px] font-semibold text-white leading-snug">
              Why this recommendation?
            </DialogTitle>
            <DialogDescription className="text-[12px] text-[#9CA3AF] leading-snug mt-2">
              {p.title}
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="px-5 py-4 space-y-4 max-h-[52vh] overflow-y-auto">
        {/* Rationale */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#9CA3AF] mb-1.5">Rationale</p>
          <p className="text-[13px] text-[#D1D5DB] leading-relaxed">{p.rationale}</p>
        </div>

        {/* Confidence */}
        <div className="bg-[#111827]/60 border border-[#1F2533] rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#9CA3AF]">Confidence</p>
            <span className="text-[14px] font-bold text-white">{confidencePct}%</span>
          </div>
          <div className="h-1.5 bg-[#1F2533] rounded-full overflow-hidden mb-2">
            <div className="h-full rounded-full" style={{ width: `${confidencePct}%`, backgroundColor: confidenceColor }} />
          </div>
          <p className="text-[11px] text-[#9CA3AF] leading-relaxed">{p.confidence?.description}</p>
        </div>

        {/* Evidence */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#9CA3AF] mb-2">Supporting Evidence ({p.evidence.length})</p>
          {p.evidence.length === 0 ? (
            <p className="text-[11px] text-[#6B7280]">No direct evidence recorded.</p>
          ) : (
            <div className="space-y-2">
              {p.evidence.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2 bg-[#111827]/40 border border-[#1F2533] rounded-lg px-3 py-2">
                  <CheckCircle2 size={12} className="text-green-500 mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#E5E7EB] leading-snug">{ev.sourceName || "Evidence"}</p>
                    {ev.content && <p className="text-[10px] text-[#9CA3AF] leading-relaxed truncate">"{ev.content}"</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Contributing agents */}
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.5px] text-[#9CA3AF] mb-2">Contributing Agents</p>
          <div className="flex flex-wrap gap-2">
            {p.agents.map((a) => (
              <div key={a.key} className="inline-flex items-center gap-1.5 bg-[#111827]/60 border border-[#1F2533] rounded-md px-2 py-1">
                <Bot size={11} className="text-indigo-400" />
                <span className="text-[11px] font-medium text-[#E5E7EB]">{a.name}</span>
                <span className="text-[10px] text-[#6B7280]">{a.role}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-5 py-3 border-t border-[#1F2533] flex items-center justify-between">
        <span className="text-[10px] text-[#6B7280]">
          Generated {new Date(p.generatedAt).toLocaleString()}
        </span>
      </div>
    </>
  );
}