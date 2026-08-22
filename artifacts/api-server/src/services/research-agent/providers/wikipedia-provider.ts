/**
 * WikipediaProvider — Provider Layer adapter around the existing web.ts
 * Wikipedia REST client (free, no API key required).
 *
 * This is a pure wrapper: the founded/industry/HQ/employees/revenue/
 * key-people/overview extraction logic in web.ts is untouched and remains the
 * single source of truth. The provider only moves the call behind the common
 * Provider interface and wraps its payload in a normalized envelope.
 */

import { gatherWebEvidence, type WebEvidenceItem } from "../web";
import type { Provider, ProviderEnvelope, ProviderRequest } from "./types";

export const WIKIPEDIA_PROVIDER_NAME = "wikipedia";

export const wikipediaProvider: Provider<WebEvidenceItem[]> = {
  name: WIKIPEDIA_PROVIDER_NAME,

  async fetch(request: ProviderRequest): Promise<ProviderEnvelope<WebEvidenceItem[]>> {
    // Delegates to the existing, verified web.ts implementation — no rewrite.
    const items = await gatherWebEvidence(request.query);

    return {
      providerName: WIKIPEDIA_PROVIDER_NAME,
      // Original evidence preserved verbatim for the Evidence layer (later phase).
      rawResponse: items,
      fetchedAt: new Date().toISOString(),
      data: items,
      confidenceHint:
        items.length > 0 ? items.reduce((sum, item) => sum + item.reliability, 0) / items.length : 0,
    };
  },
};
