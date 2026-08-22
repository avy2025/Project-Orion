/**
 * ProviderRegistry — minimal router over the Provider layer.
 *
 * Intentionally trivial for now: exactly one provider (Wikipedia). Its job is
 * to be the single seam through which the Research Agent's engine obtains
 * external data, so future sources (Apollo, web search, …) plug in HERE
 * without ever touching engine.ts or the Research Agent again.
 */

import { wikipediaProvider } from "./wikipedia-provider";
import type { WebEvidenceItem } from "../web";
import type { Provider, ProviderEnvelope, ProviderRequest } from "./types";

const providers: Record<string, Provider<WebEvidenceItem[]>> = {
  [wikipediaProvider.name]: wikipediaProvider,
};

/**
 * Route a normalized request to the appropriate provider and return its
 * normalized envelope. With a single registered provider every request is
 * served by WikipediaProvider (which degrades to an empty data set when
 * nothing is found), preserving prior behavior exactly.
 */
export async function routeProviderRequest(
  request: ProviderRequest,
): Promise<ProviderEnvelope<WebEvidenceItem[]>> {
  const provider = providers[wikipediaProvider.name];
  return provider.fetch(request);
}
