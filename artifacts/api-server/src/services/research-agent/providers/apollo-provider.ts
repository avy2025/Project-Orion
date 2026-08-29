/**
 * ApolloOrganizationProvider — Provider Layer adapter around the Apollo.io
 * Organization Enrichment REST API (GET /api/v1/organizations/enrich).
 *
 * Runs ALONGSIDE WikipediaProvider for `request.type: "company"` (registered
 * as an additional entry in the provider registry, not a fallback): both
 * providers' seeds land in the same evidence pool so the engine's existing
 * contradiction detector sees both sources' values naturally.
 *
 * Real response shape (verified live against tesla.com / stripe.com):
 *   200 + { organization: { founded_year: 2003, industry: "automotive",
 *     estimated_num_employees: 135000, annual_revenue: 94827000000,
 *     annual_revenue_printed: "94.8B", total_funding?, city, state, country,
 *     short_description, suborganizations[], … } }
 *   No match → 200 + {} (organization key absent).
 * Field names below are taken from that observed payload — do not "fix" them.
 *
 * Cost: Organization Enrichment consumes 1 Apollo API credit per organization
 * lookup. Credit cost is carried on ProviderEnvelope.creditCost and persisted
 * to provider_call_log by the engine.
 *
 * Auth follows the llm.ts accessor convention (key read from env inside this
 * module, null when unset — callers degrade gracefully), NOT the OAuth
 * module-const pattern used by integrations/connections.ts.
 */

import type { WebEvidenceItem } from "../web";
import type { Provider, ProviderEnvelope, ProviderRequest } from "./types";

export const APOLLO_PROVIDER_NAME = "apollo";

const APOLLO_API_BASE = "https://api.apollo.io/api/v1";
const TIMEOUT_MS = 8000;

/** llm.ts-style accessor: key-or-null, never logged. */
function apolloApiKey(): string | null {
  const key = process.env.APOLLO_API_KEY?.trim();
  return key ? key : null;
}

/**
 * Map a free-text target name to a registrable domain for Apollo's
 * domain-based lookup. Best-effort heuristic:
 *   "tesla.com"                      → "tesla.com"
 *   "https://www.tesla.com/about?x"  → "tesla.com"
 *   "Tesla"                          → null (no dot — cannot resolve safely)
 * Returns null when nothing domain-shaped can be extracted; the caller then
 * degrades to an empty result instead of spending credits on a guess.
 */
export function domainFromQuery(query: string): string | null {
  let host = query.trim().toLowerCase();
  if (!host) return null;
  host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // scheme
  host = host.replace(/^www\./, "");
  host = host.split(/[/?#]/)[0]; // path/query/hash
  host = host.split(":")[0]; // port
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  if (!/\.[a-z]{2,}$/.test(host)) return null;
  return host;
}

async function fetchOrganization(
  domain: string,
): Promise<Record<string, unknown> | null> {
  const key = apolloApiKey();
  if (!key) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${APOLLO_API_BASE}/organizations/enrich?domain=${encodeURIComponent(domain)}`, {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-api-key": key,
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      // Fail-silent like web.ts — but flag status so credit/auth problems are visible.
      console.warn(`[apollo] Organization Enrichment returned HTTP ${res.status} for "${domain}".`);
      return null;
    }
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function formatEmployees(n: number): string {
  return n.toLocaleString("en-US");
}

function formatMoney(printed: string): string {
  return printed.startsWith("$") ? printed : `$${printed}`;
}

/**
 * Derived quality signal in [0,1] — Apollo provides no confidence of its own,
 * so this is field completeness over a fixed checklist of the six firmographic
 * fields we normalize below (founded year, industry, employees, revenue, HQ,
 * description). All present → 1.0; none → 0.
 */
function confidenceFrom(org: Record<string, unknown>): number {
  const checks = [
    num(org.founded_year) != null || /^\d{4}$/.test(str(org.founded_year)),
    Boolean(str(org.industry)),
    num(org.estimated_num_employees) != null,
    Boolean(str(org.annual_revenue_printed)) || num(org.annual_revenue) != null,
    Boolean(str(org.city)) || Boolean(str(org.country)),
    Boolean(str(org.short_description)),
  ];
  return checks.filter(Boolean).length / checks.length;
}

/** Normalize one verified-shape Apollo organization payload into Wikipedia-convention items. */
function normalizeOrganization(
  org: Record<string, unknown>,
  domain: string,
): WebEvidenceItem[] {
  const items: WebEvidenceItem[] = [];
  const sourceName = "Apollo";
  const sourceUrl =
    str(org.linkedin_url) ||
    str(org.website_url) ||
    `https://${domain}`;

  const push = (
    category: string,
    factLabel: string,
    factValue: string,
    snippet: string,
    reliability: number,
  ) => {
    items.push({ category, factLabel, factValue, sourceName, sourceUrl, snippet, reliability });
  };

  const name = str(org.name) || domain;

  const foundedYear = org.founded_year != null ? String(num(org.founded_year) ?? str(org.founded_year)) : "";
  if (foundedYear) {
    push("expansion", "Founded", foundedYear, `${name} was founded in ${foundedYear}.`, 0.8);
  }

  const industry = str(org.industry);
  const secondary = Array.isArray(org.secondary_industries)
    ? org.secondary_industries.map((s) => str(s)).filter(Boolean)
    : [];
  if (industry) {
    const fullIndustry = [industry, ...secondary].join(", ");
    push("technology_adoption", "Industry", fullIndustry, `${name} operates in the ${industry} space.`, 0.8);
  }

  const hqParts = [str(org.city), str(org.state), str(org.country)].filter(Boolean);
  if (hqParts.length > 0) {
    const hq = hqParts.join(", ");
    push("expansion", "Headquarters", hq, `${name} is headquartered in ${hq}.`, 0.85);
  }

  const employees = num(org.estimated_num_employees);
  if (employees != null) {
    const value = formatEmployees(employees);
    push("hiring", "Employees", value, `${name} employs approximately ${value} people.`, 0.75);
  }

  const revenuePrinted = str(org.annual_revenue_printed) || str(org.organization_revenue_printed);
  if (revenuePrinted) {
    const value = formatMoney(revenuePrinted);
    push("annual_revenue", "Revenue", value, `${name} reported revenue of ${value}.`, 0.75);
  }

  const fundingPrinted = str(org.total_funding_printed);
  if (fundingPrinted) {
    const value = formatMoney(fundingPrinted);
    push("expansion", "Total Funding", value, `${name} has raised ${value} in total funding.`, 0.7);
  }

  const description = str(org.short_description);
  if (description) {
    items.push({
      category: "expansion",
      factLabel: "Overview",
      factValue: description.slice(0, 240) + (description.length > 240 ? "…" : ""),
      sourceName,
      sourceUrl,
      snippet: description.slice(0, 400),
      reliability: 0.7,
    });
  }

  return items;
}

export const apolloOrganizationProvider: Provider<WebEvidenceItem[]> = {
  name: APOLLO_PROVIDER_NAME,

  async fetch(request: ProviderRequest): Promise<ProviderEnvelope<WebEvidenceItem[]>> {
    const fetchedAt = new Date().toISOString();
    const empty: WebEvidenceItem[] = [];

    // Apollo matches by domain. A domain can arrive two ways, in preference
    // order:
    //   1. request.domain — a confident domain derived from evidence already
    //      gathered for free (Wikipedia's infobox "Website" field), not guessed.
    //   2. domainFromQuery(query) — the input was already domain-shaped.
    // Plain free-text names (e.g. "Stripe") resolve to neither unless Wikipedia
    // supplied a website, in which case Apollo is skipped without spending
    // credits rather than guessing a domain (see the class docstring).
    const directDomain = domainFromQuery(request.query);
    const viaWebsite = !directDomain && Boolean(request.domain?.trim());
    const domain = viaWebsite ? request.domain!.trim() : directDomain;
    if (!domain) {
      console.warn(`[apollo] no resolvable domain for "${request.query}" (plain name and no Wikipedia website field); returning fallback (no API call).`);
      return { providerName: APOLLO_PROVIDER_NAME, rawResponse: null, fetchedAt, data: empty, confidenceHint: 0, creditCost: null, callType: "lookup-skipped", resolvedVia: null };
    }
    if (!apolloApiKey()) {
      console.warn(`[apollo] no APOLLO_API_KEY set; returning fallback (no API call). domain="${domain}" resolvedVia=${viaWebsite ? "wikipedia-website" : "query"}`);
      return { providerName: APOLLO_PROVIDER_NAME, rawResponse: null, fetchedAt, data: empty, confidenceHint: 0, creditCost: null, callType: "lookup-skipped", resolvedVia: viaWebsite ? "wikipedia-website" : "query" };
    }

    // Full, untouched Apollo payload — persisted verbatim downstream.
    const resolvedVia = viaWebsite ? "wikipedia-website" : "query";
    const callType = viaWebsite ? "enrichment-via-website" : "enrichment";
    console.log(`[apollo] live Organization Enrichment call made for "${domain}" (resolvedVia=${resolvedVia}).`);
    const rawResponse = await fetchOrganization(domain);

    // No-match comes back as 200 + {} (organization key absent) — degrade to empty, never throw.
    const org =
      rawResponse && typeof rawResponse === "object" && rawResponse.organization != null
        ? (rawResponse.organization as Record<string, unknown>)
        : null;

    const items = org ? normalizeOrganization(org, domain) : empty;
    return {
      providerName: APOLLO_PROVIDER_NAME,
      rawResponse,
      fetchedAt,
      data: items,
      confidenceHint: org ? confidenceFrom(org) : 0,
      creditCost: 1,
      callType,
      resolvedVia,
    };
  },
};
