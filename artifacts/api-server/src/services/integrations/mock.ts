/**
 * Mock CRM Provider — built-in sandbox for dev, demos, and E2E
 *
 * An in-memory, deterministic fake of an external CRM (HubSpot-shaped) so the
 * full sync pipeline can be exercised with zero external credentials. Each
 * connection gets its own isolated portal. Records are seeded to overlap with
 * Orion's own seeded master data (snowflake.com / databricks.com / stripe.com)
 * so syncs exercise create + update + conflict paths, plus brand-new accounts.
 *
 * A dev-only mutation endpoint (`GET/POST /internal/mock-crm`) lets E2E tests
 * and demos force changes on the "CRM side" to prove conflict resolution.
 */

import {
  CrmCompanyRecord,
  CrmContactRecord,
  CrmProviderAdapter,
  ProviderContext,
  ProviderProfile,
  PulledCompanies,
  PulledContacts,
} from "./types";

interface MockCompany extends CrmCompanyRecord {}
interface MockContact extends CrmContactRecord {}

interface MockPortal {
  companies: MockCompany[];
  contacts: MockContact[];
}

// ─── Store ───────────────────────────────────────────────────────────────────

/// A registry keyed by connection id. In-memory means a server restart resets
/// the virtual CRM, which is acceptable for a sandbox provider.
const portals = new Map<string, MockPortal>();

function getPortal(portalId: string): MockPortal {
  let p = portals.get(portalId);
  if (!p) {
    p = seedPortal(portalId);
    portals.set(portalId, p);
  }
  return p;
}

/** Deterministic seed data (stable external ids for the E2E harness). */
function seedPortal(portalId: string): MockPortal {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600_000);

  /** Companies purposely matching Orion's seeded master data. */
  const companies: MockCompany[] = [
    {
      externalId: "mock-comp-databricks",
      name: "Databricks",
      domain: "databricks.com",
      industry: "AI & Data Platform",
      annualRevenue: "$2.6B",
      employeeCount: 8000,
      website: "https://www.databricks.com",
      headquarters: "San Francisco, CA",
      description: "Data + AI company (CRM-synced)",
      modifiedAt: hoursAgo(30),
    },
    {
      externalId: "mock-comp-snowflake",
      name: "Snowflake Inc.",
      domain: "snowflake.com",
      industry: "Cloud Data Platform",
      annualRevenue: "$3.4B",
      employeeCount: 7000,
      website: "https://www.snowflake.com",
      headquarters: "Bozeman, MT",
      description: "Data cloud (CRM-synced)",
      modifiedAt: hoursAgo(48),
    },
    {
      externalId: "mock-comp-stripe",
      name: "Stripe",
      domain: "stripe.com",
      industry: "Financial Infrastructure",
      annualRevenue: "$14B",
      employeeCount: 12000,
      website: "https://stripe.com",
      headquarters: "South San Francisco, CA",
      description: "Payments platform (CRM-synced)",
      modifiedAt: hoursAgo(30),
    },
    {
      externalId: "mock-comp-vertex",
      name: "Vertex Analytics",
      domain: "vertexanalytics.io",
      industry: "Enterprise Software",
      annualRevenue: "$120M",
      employeeCount: 380,
      website: "https://www.vertexanalytics.io",
      headquarters: "Denver, CO",
      description: "B2B marketing analytics (new account)",
      modifiedAt: hoursAgo(6),
    },
    {
      externalId: "mock-comp-northwind",
      name: "Northwind Compute",
      domain: "northwindcompute.com",
      industry: "Cloud Infrastructure",
      annualRevenue: "$64M",
      employeeCount: 210,
      website: "https://www.northwindcompute.com",
      headquarters: "Austin, TX",
      description: "GPU cloud for inference (new account)",
      modifiedAt: hoursAgo(3),
    },
  ];

  const contacts: MockContact[] = [
    {
      externalId: "mock-ctc-1",
      firstName: "Priya",
      lastName: "Natarajan",
      email: "priya.natarajan@databricks.com",
      phone: "+1-415-555-0142",
      jobTitle: "Director, Enterprise Accounts",
      department: "Sales",
      companyExternalId: "mock-comp-databricks",
      modifiedAt: hoursAgo(20),
    },
    {
      externalId: "mock-ctc-2",
      firstName: "Marcus",
      lastName: "Weber",
      email: "marcus.weber@snowflake.com",
      phone: "+1-650-555-0193",
      jobTitle: "VP, Alliances",
      department: "Partnerships",
      companyExternalId: "mock-comp-snowflake",
      modifiedAt: hoursAgo(26),
    },
    {
      externalId: "mock-ctc-3",
      firstName: "Dana",
      lastName: "Kim",
      email: "dana.kim@vertexanalytics.io",
      phone: "+1-303-555-0177",
      jobTitle: "Head of Marketing",
      department: "Marketing",
      companyExternalId: "mock-comp-vertex",
      modifiedAt: hoursAgo(4),
    },
  ];

  void portalId;
  return { companies, contacts };
}

// ─── Provider implementation ─────────────────────────────────────────────────

export function createMockAdapter(ctx: ProviderContext): CrmProviderAdapter {
  const portalId = "mock-" + ctx.connection.id;
  return {
    provider: "hubspot",

    async profile(): Promise<ProviderProfile> {
      return {
        accountEmail: "sandbox@orion-demo.hubspot",
        portalLabel: "Orion Sandbox Portal",
      };
    },

    async getChangedCompanies(
      since: Date,
      cursor?: string | null,
    ): Promise<PulledCompanies> {
      const portal = getPortal(portalId);
      const records = portal.companies
        .filter((c) => c.modifiedAt.getTime() > since.getTime())
        .sort((a, b) => a.modifiedAt.getTime() - b.modifiedAt.getTime());

      const offset = cursor ? Number(cursor) : 0;
      const page = records.slice(offset, offset + 3);
      return {
        records: page,
        hasMore: offset + 3 < records.length,
        cursor: page.length > 0 ? String(offset + page.length) : null,
      };
    },

    async getChangedContacts(
      since: Date,
      cursor?: string | null,
    ): Promise<PulledContacts> {
      const portal = getPortal(portalId);
      const records = portal.contacts
        .filter((c) => c.modifiedAt.getTime() > since.getTime())
        .sort((a, b) => a.modifiedAt.getTime() - b.modifiedAt.getTime());

      const offset = cursor ? Number(cursor) : 0;
      const page = records.slice(offset, offset + 5);
      return {
        records: page,
        hasMore: offset + 5 < records.length,
        cursor: page.length > 0 ? String(offset + page.length) : null,
      };
    },
  };
}

// ─── Dev/test mutation surface (guarded by the route layer) ──────────────────

export type MockMutation =
  | { recordType: "company"; externalId: string; field: string; value: string | number | null }
  | { recordType: "contact"; externalId: string; field: string; value: string | number | null };

/** Mutate a record inside a connection's mock portal (dev-only route). */
export function mutateMockRecord(connectionId: string, m: MockMutation): boolean {
  const portal = getPortal("mock-" + connectionId);
  if (m.recordType === "company") {
    const comp = portal.companies.find((c) => c.externalId === m.externalId);
    if (!comp) return false;
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore dynamic field hit
    (comp as unknown as Record<string, unknown>)[m.field] = m.value;
    comp.modifiedAt = new Date();
    return true;
  }
  const ctc = portal.contacts.find((c) => c.externalId === m.externalId);
  if (!ctc) return false;
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore dynamic field hit
  (ctc as unknown as Record<string, unknown>)[m.field] = m.value;
  ctc.modifiedAt = new Date();
  return true;
}

/** Reset a portal back to its seeded state (dev-only). */
export function resetMockPortal(connectionId: string): void {
  const portal = getPortal("mock-" + connectionId);
  const fresh = seedPortal("mock-" + connectionId);
  portal.companies = fresh.companies;
  portal.contacts = fresh.contacts;
}