/**
 * Optional LLM provider client for the Research Agent.
 *
 * Project Orion is provider-agnostic (SRS §11.2, TA-AI-01). This module reads
 * the environment for a configured provider and, when one is present, calls it
 * with tool-use/function-calling to gather evidence. When no provider key is
 * configured, the Research Agent falls back to its deterministic evidence
 * engine over the Knowledge Repository (the always-available data provider).
 *
 * Supported env:
 *   LLM_PROVIDER        openai | anthropic | gemini (auto-detected from keys if absent)
 *   LLM_API_KEY         provider API key (or OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY)
 *   LLM_BASE_URL        optional custom base URL (OpenAI-compatible)
 *   LLM_MODEL           model id (defaults per provider)
 */

const OPENAI_COMPATIBLE = ["openai", "groq", "together", "openrouter", "deepseek"];
const DEFAULTS: Record<string, { model: string; baseUrl: string }> = {
  openai: { model: "gpt-4o-mini", baseUrl: "https://api.openai.com/v1" },
  groq: { model: "llama-3.3-70b-versatile", baseUrl: "https://api.groq.com/openai/v1" },
  together: { model: "meta-llama/Llama-3.3-70B-Instruct-Turbo", baseUrl: "https://api.together.xyz/v1" },
  openrouter: { model: "openai/gpt-4o-mini", baseUrl: "https://openrouter.ai/api/v1" },
  deepseek: { model: "deepseek-chat", baseUrl: "https://api.deepseek.com/v1" },
};

export interface LlmFinding {
  title: string;
  detail: string;
  tag: string;
  confidence: number; // 0–100
  category: string;
  factLabel: string;
  factValue: string;
  sourceName: string;
  sourceUrl: string | null;
  snippet: string;
}

export interface LlmResearchOutput {
  findings: LlmFinding[];
  summary: string;
}

// ── Gemini Synthesis (Phase: persistent synthesis step) ───────────────────

export interface GeminiSynthesisOutput {
  summary: string;
  /** Gemini's own confidence assessment if it provided one, else null. */
  confidence: number | null;
  /** Raw Gemini response payload — preserved untouched into evidence.rawResponse. */
  rawResponse: unknown;
  /** Token usage from usageMetadata in the Gemini response. */
  tokenUsage: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
  };
}

/**
 * Resolve the Gemini API key directly (GEMINI_API_KEY or GOOGLE_API_KEY).
 * Returns null when neither is set — callers must short-circuit before
 * attempting any API call.
 */
export function getGeminiApiKey(): string | null {
  const g = process.env.GEMINI_API_KEY?.trim();
  const goog = process.env.GOOGLE_API_KEY?.trim();
  if (g && g.length > 0) return g;
  if (goog && goog.length > 0) return goog;
  return null;
}

/**
 * Call Gemini explicitly for the synthesis role (not via auto-detect).
 *
 * When `useGoogleSearch` is true, the request includes the `google_search`
 * built-in tool so Gemini can ground its synthesis in fresh web data — useful
 * when the gathered evidence pool is stale or thin.
 *
 * Returns null on any failure so callers can fail-silent.
 */
export async function callGeminiSynthesis(args: {
  prompt: string;
  useGoogleSearch?: boolean;
}): Promise<GeminiSynthesisOutput | null> {
  const key = getGeminiApiKey();
  if (!key) return null;

  const model =
    process.env.LLM_MODEL ||
    (process.env.GEMINI_SYNTHESIS_MODEL ?? "gemini-3.7-flash") || "gemini-3.6-flash";
  const { prompt, useGoogleSearch = false } = args;

  // Build the tools array: Google Search when requested (generateContent API shape).
  // Ref: https://ai.google.dev/gemini-api/docs/generate-content/google-search
  const tools: Array<Record<string, unknown>> = [];
  if (useGoogleSearch) {
    tools.push({ google_search: {} });
  }

  try {
    const MAX_ATTEMPTS = 4;
    // Abort a single attempt that hangs (Common: a slow 503-draining HTTP response).
    const attemptTimeoutMs = Number(process.env.GEMINI_SYNTHESIS_ATTEMPT_TIMEOUT_MS) || 90_000;
    let lastStatus = 0;
    let lastBody: string | null = null;
    let lastRetryAfter: string | null = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);
      let res: Response;
      try {
        res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
          {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              ...(tools.length > 0 ? { tools } : {}),
            }),
          },
        );
      } finally {
        clearTimeout(timer);
      }

      if (res.ok) {
        const body = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          usageMetadata?: {
            promptTokenCount?: number;
            candidatesTokenCount?: number;
            totalTokenCount?: number;
          };
        };

        const text = body.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        if (!text) return null;

        const usage = body.usageMetadata ?? {};

        return {
          summary: text,
          confidence: extractConfidenceFromText(text),
          rawResponse: body,
          tokenUsage: {
            promptTokens: usage.promptTokenCount ?? 0,
            candidatesTokens: usage.candidatesTokenCount ?? 0,
            totalTokens: usage.totalTokenCount ?? 0,
          },
        };
      }

      // Transient 5xx / 429: retry with exponential backoff. Do not retry 4xx.
      const retriable = res.status >= 500 || res.status === 429;
      if (!retriable) {
        console.error("[gemini-synthesis] API error", res.status, await res.text());
        return null;
      }

      lastStatus = res.status;
      lastBody = await res.text();
      lastRetryAfter = res.headers.get("retry-after");
      // Retry after a short hold; 429 windows reset every ~minute so give the
      // retry a full minute to land in a fresh window. Cap so a truly dead
      // endpoint cannot stall the session for many minutes.
      const baseDelayMs = Number(process.env.GEMINI_SYNTHESIS_RETRY_DELAY_MS) || 1000;
      const sleepMs = Math.min(baseDelayMs * 2 ** (attempt - 1), 8 * 60 * 1000);
      console.error(
        `[gemini-synthesis] API error ${res.status} (attempt ${attempt}/${MAX_ATTEMPTS}); retrying in ${sleepMs}ms` +
          (lastRetryAfter ? `; retry-after=${lastRetryAfter}` : ""),
      );
      await new Promise((r) => setTimeout(r, sleepMs));
    }
    console.error("[gemini-synthesis] API error (final)", lastStatus, lastBody);
    if (lastRetryAfter) console.error(`[gemini-synthesis] retry-after=${lastRetryAfter} (status ${lastStatus})`);
    return null;
  } catch (err) {
    // Timeout aborts surface here; treat as a retriable 5xx-style transient.
    const aborted = err instanceof Error && err.name === "AbortError";
    console.error(`[gemini-synthesis] call failed${aborted ? " (timeout)" : ""}:`, err);
    return null;
  }
}

/**
 * Best-effort extraction of a confidence score from Gemini's natural-language
 * output. Looks for patterns like "confidence: 85" or "confidence score: 72/100".
 * Returns null when no score can be parsed — the caller documents the default.
 */
function extractConfidenceFromText(text: string): number | null {
  const m = text.match(/confidence[:\s]+(\d{1,3})\s*(?:\/\s*100)?/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n >= 0 && n <= 100 ? n : null;
}

export function getLlmProvider(): string | null {
  const configured = process.env.LLM_PROVIDER?.toLowerCase();
  if (configured) return configured;

  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) return "gemini";
  return null;
}

export function isLlmConfigured(): boolean {
  return getLlmProvider() !== null;
}

function apiKeyFor(provider: string): string | null {
  if (process.env.LLM_API_KEY) return process.env.LLM_API_KEY;
  if (provider === "openai") return process.env.OPENAI_API_KEY ?? null;
  if (provider === "anthropic") return process.env.ANTHROPIC_API_KEY ?? null;
  if (provider === "gemini") return process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? null;
  return process.env.OPENAI_API_KEY ?? null;
}

/**
 * Call an OpenAI-compatible chat-completions endpoint with a structured-output
 * tool, asking the model to return a batch of evidence-linked findings.
 * Returns null on any failure so callers can fall back deterministically.
 */
export async function callLlmResearch(input: {
  objective: string;
  companyName: string;
  planLabel: string;
  context: string;
}): Promise<LlmResearchOutput | null> {
  const provider = getLlmProvider();
  if (!provider) return null;

  const key = apiKeyFor(provider);
  if (!key) return null;

  try {
    if (provider === "anthropic") {
      return await callAnthropic({ key, input });
    }
    if (provider === "gemini") {
      return await callGemini({ key, input });
    }
    return await callOpenAiCompatible({ key, input, provider });
  } catch (err) {
    console.error("Research LLM call failed, falling back to deterministic engine:", err);
    return null;
  }
}

async function callOpenAiCompatible(args: {
  key: string;
  input: { objective: string; companyName: string; planLabel: string; context: string };
  provider: string;
}): Promise<LlmResearchOutput | null> {
  const { key, input, provider } = args;
  const defaults = DEFAULTS[provider] ?? DEFAULTS.openai;
  const baseUrl = process.env.LLM_BASE_URL || defaults.baseUrl;
  const model = process.env.LLM_MODEL || defaults.model;

  const tools = [
    {
      type: "function",
      function: {
        name: "report_research_findings",
        description:
          "Report evidence-backed findings from a company research investigation.",
        parameters: {
          type: "object",
          properties: {
            findings: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  detail: { type: "string" },
                  tag: { type: "string" },
                  confidence: { type: "number", minimum: 0, maximum: 100 },
                  category: { type: "string" },
                  factLabel: { type: "string" },
                  factValue: { type: "string" },
                  sourceName: { type: "string" },
                  sourceUrl: { type: ["string", "null"] },
                  snippet: { type: "string" },
                },
                required: [
                  "title",
                  "detail",
                  "tag",
                  "confidence",
                  "category",
                  "factLabel",
                  "factValue",
                  "sourceName",
                  "sourceUrl",
                  "snippet",
                ],
              },
            },
            summary: { type: "string" },
          },
          required: ["findings", "summary"],
        },
      },
    },
  ];

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are Orion's Research Agent. Conduct an evidence-backed company research investigation. Every finding must be traceable to a source. Ground your output in the provided context; do not fabricate sources.",
        },
        {
          role: "user",
          content: [
            `Research plan: ${input.planLabel}`,
            `Objective: ${input.objective}`,
            `Company: ${input.companyName}`,
            "",
            "Available knowledge-repository context:",
            input.context,
          ].join("\n"),
        },
      ],
      tools,
      tool_choice: "required",
    }),
  });

  if (!res.ok) {
    console.error("LLM provider error", res.status, await res.text());
    return null;
  }

  const body = (await res.json()) as {
    choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: string } }> } }>;
  };

  const toolCall = body.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!toolCall) return null;

  const parsed = JSON.parse(toolCall) as LlmResearchOutput;
  if (!Array.isArray(parsed.findings)) return null;
  return {
    findings: parsed.findings,
    summary: parsed.summary || input.objective,
  };
}

async function callAnthropic(args: {
  key: string;
  input: { objective: string; companyName: string; planLabel: string; context: string };
}): Promise<LlmResearchOutput | null> {
  // Anthropic tool-use path — JSON tool output, OpenAI-compatible semantics.
  const model = process.env.LLM_MODEL || "claude-3-5-haiku-latest";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": args.key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      temperature: 0.2,
      messages: [
        {
          role: "user",
          content: [
            `Research plan: ${args.input.planLabel}`,
            `Objective: ${args.input.objective}`,
            `Company: ${args.input.companyName}`,
            "",
            "Context:",
            args.input.context,
            "",
            "Return a JSON object only: {\"findings\":[{title,detail,tag,confidence(0-100),category,factLabel,factValue,sourceName,sourceUrl,snippet}],\"summary\":string}",
          ].join("\n"),
        },
      ],
    }),
  });

  if (!res.ok) return null;
  const body = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const text = body.content?.find((c) => c.type === "text")?.text ?? "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  const parsed = JSON.parse(match[0]) as LlmResearchOutput;
  if (!Array.isArray(parsed.findings)) return null;
  return { findings: parsed.findings, summary: parsed.summary || args.input.objective };
}

async function callGemini(args: {
  key: string;
  input: { objective: string; companyName: string; planLabel: string; context: string };
}): Promise<LlmResearchOutput | null> {
  const model =
    process.env.LLM_MODEL || (process.env.GEMINI_SYNTHESIS_MODEL ?? "gemini-3.7-flash") || "gemini-3.6-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${args.key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: [
                  `Research plan: ${args.input.planLabel}`,
                  `Objective: ${args.input.objective}`,
                  `Company: ${args.input.companyName}`,
                  "",
                  "Context:",
                  args.input.context,
                  "",
                  "Return JSON only: {\"findings\":[{title,detail,tag,confidence(0-100),category,factLabel,factValue,sourceName,sourceUrl,snippet}],\"summary\":string}",
                ].join("\n"),
              },
            ],
          },
        ],
      }),
    },
  );

  if (!res.ok) return null;
  const body = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = body.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  const parsed = JSON.parse(match[0]) as LlmResearchOutput;
  if (!Array.isArray(parsed.findings)) return null;
  return { findings: parsed.findings, summary: parsed.summary || args.input.objective };
}
