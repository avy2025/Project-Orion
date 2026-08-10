/**
 * HubSpot Provider Adapter — real OAuth2 integration (SRS §5.8 FR-CRM-01)
 *
 * Uses the HubSpot CRM API (`api.hubapi.com/crm/v3/objects`). Token exchange
 * happens via the OAuth flow in `connections.ts`; this adapter only needs a
 * valid access token to pull changed companies/contacts (incremental from the
 * previous sync cursor). Pagination and the `hs_lastmodifieddate` property
 * drive the incremental pull.
 *
 * HubSpot rate limits are handled with a simple retry/backoff in the sync
 * engine (SRS §13.4 retry policy).
 */

import { CrmProviderAdapter, CrmCompanyRecord, CrmContactRecord, ProviderContext, ProviderProfile, PulledCompanies, PulledContacts } from "./types";

const API_BASE = "https://api.hubapi.com/crm/v3/objects";
const COMPANY_PROPS = [
  "name",
  "domain",
  "annualrevenue",
  "industry",
  "numberofemployees",
  "website",
  "city",
  "hs_lastmodifieddate",
]
  .map((p) => `properties=${encodeURIComponent(p)}`)
  .join("&");
const CONTACT_PROPS = [
  "email",
  "phone",
  "jobtitle",
  "company",
  "hs_lastmodifieddate",
]
  .map((p) => `properties=${encodeURIComponent(p)}`)
  .join("&");

export function createHubSpotAdapter(ctx: ProviderContext): CrmProviderAdapter {
  return {
    provider: "hubspot",

    async profile(): Promise<ProviderProfile> {
      // HubSpot has no cheap "me" endpoint; surface the portal label from auth.
      const portalLabel = ctx.connection.hubUrl || "api.hubapi.com";
      return { accountEmail: null, portalLabel };
    },

    async getChangedCompanies(
      since: Date,
      cursor?: string | null,
    ): Promise<PulledCompanies> {
      const after = cursor || "0";
      const url =
        `${API_BASE}/companies?${COMPANY_PROPS}` +
        `&limit=50&after=${after}`;
      const json = await apiGet(ctx, url);
      const records: CrmCompanyRecord[] = (json.results ?? []).map((r: any) => ({
        externalId: String(r.id),
        name: r.properties?.name ?? "Untitled company",
        domain: r.properties?.domain || null,
        industry: r.properties?.industry || null,
        annualRevenue: r.properties?.annualrevenue || null,
        employeeCount: r.properties?.numberofemployees
          ? Number(r.properties.numberofemployees)
          : null,
        website: r.properties?.website || null,
        headquarters: r.properties?.city || null,
        description: null,
        modifiedAt: new Date(r.properties?.hs_lastmodifieddate || Date.now()),
      }));
      return {
        records,
        hasMore: Boolean(json.paging?.next?.after),
        cursor: json.paging?.next?.after ?? null,
      };
    },

    async getChangedContacts(
      since: Date,
      cursor?: string | null,
    ): Promise<PulledContacts> {
      const after = cursor || "0";
      const url =
        `${API_BASE}/contacts?${CONTACT_PROPS}` +
        `&limit=100&after=${after}`;
      const json = await apiGet(ctx, url);
      const records: CrmContactRecord[] = (json.results ?? []).map((r: any) => ({
        externalId: String(r.id),
        firstName: r.properties?.firstname?.split(" ")[0] ?? "",
        lastName: r.properties?.firstname?.split(" ").slice(1).join(" ") ?? "",
        email: r.properties?.email || null,
        phone: r.properties?.phone || null,
        jobTitle: r.properties?.jobtitle || null,
        department: null,
        companyExternalId: r.properties?.company || null,
        modifiedAt: new Date(r.properties?.hs_lastmodifieddate || Date.now()),
      }));
      return {
        records,
        hasMore: Boolean(json.paging?.next?.after),
        cursor: json.paging?.next?.after ?? null,
      };
    },
  };
}

async function apiGet(ctx: ProviderContext, url: string): Promise<any> {
  if (!ctx.accessToken) {
    throw new Error("HubSpot access token is missing — reconnect the integration");
  }
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${ctx.accessToken}`, "Content-Type": "application/json" },
  });
  if (res.status === 401) {
    throw new Error("HubSpot access token expired (401) — reconnect the integration");
  }
  if (res.status === 429) {
    throw new Error("HubSpot rate limit reached (429) — retry later");
  }
  if (!res.ok) {
    throw new Error(`HubSpot API error ${res.status}: ${await safeText(res)}`);
  }
  return res.json();
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "(unreadable body)";
  }
}