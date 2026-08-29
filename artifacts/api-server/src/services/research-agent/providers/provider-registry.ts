/**
 * ProviderRegistry — capability-based router over the Provider layer.
 *
 * Providers register against a request type (`request.type`); the registry
 * fans a request out to EVERY provider registered for that capability and
 * returns all envelopes (registration order preserved). Multiple providers
 * per type run alongside each other — not as fallbacks or replacements — so
 * downstream consumers see every source's take in one result set.
 *
 * Current registrations:
 *   company → [wikipedia, apollo]        (background + structured firmographic)
 *   news    → [tavily-search]            (recent-news recency layer; Tavily
 *   free tier is 1,000 credits/month — see tavily-search-provider.ts)
 *
 * Sequencing note: the "company" fan-out is intentionally SEQUENTIAL
 * (wikipedia → apollo) rather than parallel. Apollo matches by domain, and for
 * a plain free-text name (e.g. "Stripe") it needs Wikipedia's infobox
 * "Website" field — already fetched in the same fan-out — to derive a
 * confident, not-guessed, domain. So Wikipedia must complete before Apollo
 * runs. The domain (from a Wikipedia website item) is passed to Apollo via
 * `request.domain`; Apollo still re-validates it and degrades to its no-domain
 * fallback when neither the query nor Wikipedia yields one.
 *
 * Legacy fallback: an unregistered `type: "company"` request still goes to
 * WikipediaProvider alone (the original and default source). Anything else
 * unregistered fails loudly.
 */

import { wikipediaProvider } from "./wikipedia-provider";
import { apolloOrganizationProvider, domainFromQuery } from "./apollo-provider";
import { tavilySearchProvider } from "./tavily-search-provider";
import type { WebEvidenceItem } from "../web";
import type { Provider, ProviderEnvelope, ProviderRequest, ProviderRequestType } from "./types";

// Envelope payloads differ per provider (Wikipedia/Apollo emit WebEvidenceItem[],
// Tavily emits TavilySearchItem[]) so the registry stays payload-agnostic;
// consumers narrow `envelope.data` per capability.
type Envelope = ProviderEnvelope<unknown>;

const providersByType: Partial<Record<ProviderRequestType, Provider<unknown>[]>> = {
  company: [wikipediaProvider, apolloOrganizationProvider],
  news: [tavilySearchProvider],
};

async function fetchSafely(provider: Provider<unknown>, request: ProviderRequest): Promise<Envelope> {
  try {
    return await provider.fetch(request);
  } catch (err) {
    console.error(`[registry] provider "${provider.name}" failed; degrading to empty envelope:`, err);
    const fetchedAt = new Date().toISOString();
    return {
      providerName: provider.name,
      rawResponse: null,
      fetchedAt,
      data: [],
      confidenceHint: 0,
    };
  }
}

/**
 * Derive a confident domain for Apollo from the Wikipedia envelope already
 * fetched in the same fan-out. Only a provider-supplied website domain (from
 * Wikipedia's infobox "Website" field) qualifies — we never guess a domain
 * from the plain query. Returns null when Wikipedia carried no website.
 */
function resolvedDomainFromWikipedia(wikipediaEnvelope: Envelope): string | null {
  const items = (wikipediaEnvelope?.data ?? []) as WebEvidenceItem[];
  for (const item of items) {
    const domain = item?.domain;
    if (domain && domainFromQuery(domain)) return domain;
  }
  return null;
}

/**
 * Route a normalized request to ALL providers registered for its capability
 * and return their envelopes in registration order. Each fetch is isolated:
 * a failing provider degrades to an empty envelope instead of taking down
 * its siblings. "company" requests are sequenced so Apollo can consume
 * Wikipedia's website-derived domain (see file docstring).
 */
export async function routeProviderRequest(
  request: ProviderRequest,
): Promise<Envelope[]> {
  if (request.type !== "company") {
    const providers = providersByType[request.type];
    if (!providers || providers.length === 0) {
      throw new Error(`No provider registered for type "${request.type}"`);
    }
    return Promise.all(providers.map((p) => fetchSafely(p, request)));
  }

  // ── company: sequenced wikipedia → apollo ─────────────────────────────
  const wikipediaEnvelope = await fetchSafely(wikipediaProvider, request);
  const apolloDomain = resolvedDomainFromWikipedia(wikipediaEnvelope);
  const apolloRequest: ProviderRequest = {
    ...request,
    domain: apolloDomain ?? null,
  };
  const apolloEnvelope = await fetchSafely(apolloOrganizationProvider, apolloRequest);
  return [wikipediaEnvelope, apolloEnvelope];
}
