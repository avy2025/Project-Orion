/**
 * Tavily Search provider — the recency layer ("news" capability).
 *
 * Calls Tavily's /search endpoint with topic:"news" and search_depth:"basic"
 * (1 credit/call vs 2 for "advanced") so the free pool — 1,000 API credits/
 * month, no credit card required — is rationed deliberately. Every call logs
 * its credit cost and a running monthly tally until the real ProviderCallLog
 * table lands (Phase 6).
 *
 * Fail-silent contract: if TAVILY_API_KEY is unset, or the monthly credit
 * pool is exhausted (Tavily answers with a distinct error), this provider
 * degrades to an empty-data envelope instead of throwing — the session still
 * completes on Wikipedia/Apollo evidence alone.
 */

import type { Provider, ProviderEnvelope, ProviderRequest } from "./types";

/** Normalized news item extracted from a Tavily result. */
export interface TavilySearchItem {
  title: string;
  url: string;
  snippet: string;
  /** ISO-8601 publish date when Tavily supplies one, else null. */
  publishedAt: string | null;
}

/** Secrets accessor — reads env inside the module so tests/builds never bake values in. */
function getApiKey(): string | null {
  const key = process.env.TAVILY_API_KEY;
  return key && key.trim().length > 0 ? key.trim() : null;
}

// Lightweight free-tier tracking (in-memory; resets on process restart).
const MONTHLY_CREDIT_CAP = 1_000;
let usageMonth = "";
let monthlyCalls = 0;

function noteCreditCall(query: string, depth: "basic" | "advanced"): void {
  const cost = depth === "advanced" ? 2 : 1;
  const month = new Date().toISOString().slice(0, 7);
  if (month !== usageMonth) {
    usageMonth = month;
    monthlyCalls = 0;
  }
  monthlyCalls += 1;
  console.log(
    `[tavily-search] "${query}" depth=${depth} — ${cost} credit(s) · ${monthlyCalls} call(s) logged this month (${usageMonth}, free cap ${MONTHLY_CREDIT_CAP})`,
  );
}

/** True when an error response looks like the monthly pool running dry. */
function looksLikeQuotaExhausted(status: number, body: string): boolean {
  if (status === 429) return true;
  const lower = body.toLowerCase();
  return (
    lower.includes("quota") ||
    lower.includes("credit") ||
    lower.includes("usage limit") ||
    lower.includes("plan limit")
  );
}

interface RawTavilyResult {
  title?: unknown;
  url?: unknown;
  content?: unknown;
  score?: unknown;
  published_date?: unknown;
}

interface RawTavilyResponse {
  query?: unknown;
  answer?: unknown;
  results?: unknown;
  response_time?: unknown;
}

export async function fetchTavilyNews(
  request: ProviderRequest,
): Promise<ProviderEnvelope<TavilySearchItem[]>> {
  const empty = (): ProviderEnvelope<TavilySearchItem[]> => ({
    providerName: "tavily-search",
    rawResponse: null,
    fetchedAt: new Date().toISOString(),
    data: [],
    confidenceHint: 0,
  });

  const apiKey = getApiKey();
  if (!apiKey) {
    console.warn(
      "[tavily-search] TAVILY_API_KEY not set — skipping news search; session continues without recency evidence",
    );
    return empty();
  }

  // Reproducible probe request (2026-08-24): POST https://api.tavily.com/search
  // { query, topic:"news", search_depth:"basic", max_results:5 }
  const depth = "basic" as const;
  try {
    noteCreditCall(request.query, depth);
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: request.query,
        topic: "news",
        search_depth: depth,
        max_results: 5,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      if (looksLikeQuotaExhausted(res.status, errBody)) {
        console.warn(
          `[tavily-search] monthly credit pool exhausted or rate-limited (HTTP ${res.status}) — degrading to empty envelope until quota resets`,
        );
      } else {
        console.warn(`[tavily-search] HTTP ${res.status} from /search — degrading to empty envelope`);
      }
      return empty();
    }

    const raw = (await res.json()) as RawTavilyResponse;
    const results = Array.isArray(raw.results) ? (raw.results as RawTavilyResult[]) : [];

    const items: TavilySearchItem[] = [];
    let scoreSum = 0;
    let scoreCount = 0;
    for (const r of results) {
      if (typeof r.title !== "string" || typeof r.url !== "string") continue;
      const published =
        typeof r.published_date === "string" && r.published_date.trim().length > 0
          ? new Date(r.published_date)
          : null;
      const score = typeof r.score === "number" ? r.score : null;
      if (score !== null) {
        scoreSum += score;
        scoreCount += 1;
      }
      items.push({
        title: r.title,
        url: r.url,
        snippet: typeof r.content === "string" ? r.content.slice(0, 400) : "",
        publishedAt: published && !Number.isNaN(published.getTime()) ? published.toISOString() : null,
      });
    }

    return {
      providerName: "tavily-search",
      rawResponse: raw,
      fetchedAt: new Date().toISOString(),
      data: items,
      confidenceHint: scoreCount > 0 ? Math.min(1, Math.max(0, scoreSum / scoreCount)) : 0,
    };
  } catch (err) {
    console.error("[tavily-search] unexpected failure — degrading to empty envelope:", err);
    return empty();
  }
}

export const tavilySearchProvider: Provider<TavilySearchItem[]> = {
  name: "tavily-search",
  fetch: fetchTavilyNews,
};
