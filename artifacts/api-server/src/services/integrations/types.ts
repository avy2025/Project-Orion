/**
 * CRM Provider Adapter interface (SRS §5.8 FR-CRM, UC-03)
 *
 * A provider adapter abstracts one external system (HubSpot today; Salesforce,
 * Dynamics 365, Zoho, Pipedrive next — SRS line ~61). It exposes a stable
 * "changed records since" pull API so the sync engine can run incremental syncs
 * without caring which provider is behind the connection.
 */

import type { IntegrationConnection } from "@workspace/db/schema";

/** A company as represented in the external CRM. */
export interface CrmCompanyRecord {
  externalId: string;
  name: string;
  domain: string | null;
  industry: string | null;
  annualRevenue: string | null;
  employeeCount: number | null;
  website: string | null;
  headquarters: string | null;
  description: string | null;
  /** Last-modified timestamp reported by the external system. */
  modifiedAt: Date;
}

/** A contact as represented in the external CRM. */
export interface CrmContactRecord {
  externalId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  department: string | null;
  /** External id of the owning company record, if known. */
  companyExternalId: string | null;
  modifiedAt: Date;
}

export interface PulledCompanies {
  records: CrmCompanyRecord[];
  hasMore: boolean;
  /** Opaque continuation token for paginated pulls. */
  cursor?: string | null;
}

export interface PulledContacts {
  records: CrmContactRecord[];
  hasMore: boolean;
  cursor?: string | null;
}

export interface ProviderProfile {
  accountEmail: string | null;
  portalLabel: string | null;
}

/** Connection + credential context handed to the adapter at build time. */
export interface ProviderContext {
  connection: IntegrationConnection;
  /** Decrypted plaintext access token (dev/oauth exchange). */
  accessToken: string | null;
  refreshToken: string | null;
}

/**
 * The contract every provider implement must satisfy. `health()` should throw
 * when the connection is unusable (expired token, revoked OAuth, ...) so the
 * sync engine can mark the connection `error` + log the failure (UC-03 F1/F2).
 */
export interface CrmProviderAdapter {
  readonly provider: string;
  profile(): Promise<ProviderProfile>;
  getChangedCompanies(since: Date, cursor?: string | null): Promise<PulledCompanies>;
  getChangedContacts(since: Date, cursor?: string | null): Promise<PulledContacts>;
}