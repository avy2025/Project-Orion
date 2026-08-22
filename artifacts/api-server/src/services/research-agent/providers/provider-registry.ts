/**
 * ProviderRegistry — capability-based router over the Provider layer.
 *
 * Providers register against a request type (`request.type`); the registry
 * looks up the provider for the requested capability and delegates. This is
 * the single seam future sources (Apollo, web search, …) plug into: register
 * one entry below, no engine or Research Agent changes required.
 *
 * Legacy fallback: unregistered `type: "company"` requests still go to
 * WikipediaProvider (the original and default source). Anything else
 * unregistered fails loudly.
 */

import { wikipediaProvider } from "./wikipedia-provider";
import type { WebEvidenceItem } from "../web";
import type { Provider, ProviderEnvelope, ProviderRequest, ProviderRequestType } from "./types";

const providersByType: Partial<Record<ProviderRequestType, Provider<WebEvidenceItem[]>>> = {
  company: wikipediaProvider,
};

/**
 * Route a normalized request to the provider registered for its capability
 * and return the normalized envelope.
 */
export async function routeProviderRequest(
  request: ProviderRequest,
): Promise<ProviderEnvelope<WebEvidenceItem[]>> {
  const provider = providersByType[request.type];
  if (provider) return provider.fetch(request);

  if (request.type === "company") {
    // Default capability — fall back to Wikipedia even if unregistered.
    return wikipediaProvider.fetch(request);
  }
  throw new Error(`No provider registered for type "${request.type}"`);
}
