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
  const model = process.env.LLM_MODEL || "gemini-2.0-flash";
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
