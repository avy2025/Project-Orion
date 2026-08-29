/**
 * Provider Layer — common contracts for external data sources.
 *
 * Every data source (Wikipedia today; Apollo, web search, … later) implements
 * `Provider`: it accepts a normalized request and returns a normalized
 * envelope. `rawResponse` preserves the provider's original payload untouched
 * so the Evidence layer can attach "original evidence" in a later phase —
 * do not discard or reshape it during normalization.
 */

export type ProviderRequestType = "company" | "person" | "news";

export interface ProviderRequest {
  type: ProviderRequestType;
  query: string;
  /**
   * Optional pre-resolved registrable domain for the target, derived from a
   * trusted source (e.g. Wikipedia's infobox "Website" field) rather than
   * guessed. Providers that match by domain (Apollo) prefer this over parsing
   * `query`; others ignore it.
   */
  domain?: string | null;
}

export interface ProviderEnvelope<T = unknown> {
  /** Registry key of the provider that produced this envelope. */
  providerName: string;
  /** Original provider payload, preserved verbatim. */
  rawResponse: unknown;
  /** ISO-8601 timestamp of when the data was fetched. */
  fetchedAt: string;
  /** Normalized data extracted from the raw response. */
  data: T;
  /** Optional quality signal in [0,1]; consumers may ignore it. */
  confidenceHint: number;
  /** Credit cost for this call — null for always-free providers (Wikipedia). */
  creditCost?: number | null;
  /**
   * Call-type discriminator persisted to provider_call_log. Providers may set
   * this to distinguish a live call from a fallback/no-op (e.g. Apollo uses
   * "enrichment" for a live lookup vs "lookup-skipped" when no domain or no
   * API key is present). The engine defaults to the request-class tag when a
   * provider omits it.
   */
  callType?: string | null;
  /**
   * Where the domain used for this call came from, when the provider matched
   * by domain: "query" (the input was already domain-shaped) vs
   * "wikipedia-website" (resolved from Wikipedia's infobox "Website" field).
   * Null when no domain was available. For debugging/observability only.
   */
  resolvedVia?: string | null;
}

export interface Provider<T = unknown> {
  readonly name: string;
  fetch(request: ProviderRequest): Promise<ProviderEnvelope<T>>;
}
