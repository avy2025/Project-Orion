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
 * Legacy fallback: an unregistered `type: "company"` request still goes to
 * WikipediaProvider alone (the original and default source). Anything else
 * unregistered fails loudly.
 */

import { wikipediaProvider } from "./wikipedia-provider";
import { apolloOrganizationProvider } from "./apollo-provider";
import { tavilySearchProvider } from "./tavily-search-provider";
import type { Provider, ProviderEnvelope, ProviderRequest, ProviderRequestType } from "./types";

// Envelope payloads differ per provider (Wikipedia/Apollo emit WebEvidenceItem[],
// Tavily emits TavilySearchItem[]) so the registry stays payload-agnostic;
// consumers narrow `envelope.data` per capability.
type Envelope = ProviderEnvelope<unknown>;

const providersByType: Partial<Record<ProviderRequestType, Provider<unknown>[]>> = {
  company: [wikipediaProvider, apolloOrganizationProvider],
  news: [tavilySearchProvider],
};

/**
 * Route a normalized request to ALL providers registered for its capability
 * and return their envelopes in registration order. Each fetch is isolated:
 * a failing provider degrades to an empty envelope instead of taking down
 * its siblings.
 */
export async function routeProviderRequest(
  request: ProviderRequest,
): Promise<Envelope[]> {
  const providers = providersByType[request.type];
  if (!providers || providers.length === 0) {
    if (request.type === "company") {
      // Default capability — fall back to Wikipedia even if unregistered.
      return [await wikipediaProvider.fetch(request)];
    }
    throw new Error(`No provider registered for type "${request.type}"`);
  }

  return Promise.all(
    providers.map(async (provider): Promise<Envelope> => {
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
    }),
  );
}
