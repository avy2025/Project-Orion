/**
 * Integration Connections service (SRS §5.8 FR-CRM-01)
 *
 * Manages the `integration_connections` lifecycle: create (mock or OAuth2),
 * list, update sync policy, archive, and turn a connection row into a live
 * provider adapter with decrypted credentials. The OAuth exchange for HubSpot
 * lives here too (token endpoint + authorize URL builder).
 */

import { eq, and, desc, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  integrationConnections,
  type IntegrationConnection,
  type IntegrationConfig,
} from "@workspace/db/schema";
import { NotFoundError } from "../../middlewares/error-handler";
import { CrmProviderAdapter, ProviderContext } from "./types";
import { createMockAdapter, resetMockPortal } from "./mock";
import { createHubSpotAdapter } from "./hubspot";

// ─── Env-derived OAuth config ────────────────────────────────────────────────

const HUBSPOT_CLIENT_ID = process.env.HUBSPOT_CLIENT_ID || null;
const HUBSPOT_CLIENT_SECRET = process.env.HUBSPOT_CLIENT_SECRET || null;
const HUBSPOT_REDIRECT_URI =
  process.env.HUBSPOT_REDIRECT_URI ||
  "http://localhost:5173/settings/integrations/callback";

export interface CreateConnectionInput {
  orgId: string;
  userId: string | null;
  name: string;
  provider?: string;
  /** oauth2 (real HubSpot) | mock (built-in sandbox) */
  authType?: "oauth2" | "mock";
  hubUrl?: string | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  tokenExpiresAt?: Date | null;
  accountEmail?: string | null;
  syncMode?: "manual" | "scheduled";
  syncIntervalMinutes?: number;
  syncDirection?: "inbound" | "outbound" | "bidirectional";
  conflictPolicy?: "review" | "crm_wins" | "orion_wins";
}

export type ConnectionPatch = Partial<
  Pick<
    IntegrationConnection,
    | "name"
    | "status"
    | "syncMode"
    | "syncDirection"
    | "syncIntervalMinutes"
    | "conflictPolicy"
    | "hubUrl"
    | "config"
  >
>;

// ─── Create ──────────────────────────────────────────────────────────────────

export async function createConnection(
  input: CreateConnectionInput,
): Promise<IntegrationConnection> {
  const [row] = await db
    .insert(integrationConnections)
    .values({
      orgId: input.orgId,
      createdBy: input.userId,
      provider: input.provider ?? "hubspot",
      name: input.name,
      authType: input.authType ?? "oauth2",
      hubUrl: input.hubUrl ?? null,
      accountEmail: input.accountEmail ?? null,
      accessTokenEnc: input.accessToken ?? null,
      refreshTokenEnc: input.refreshToken ?? null,
      tokenExpiresAt: input.tokenExpiresAt ?? null,
      syncMode: input.syncMode ?? "manual",
      syncIntervalMinutes: input.syncIntervalMinutes ?? 15,
      syncDirection: input.syncDirection ?? "inbound",
      conflictPolicy: input.conflictPolicy ?? "review",
      status: input.authType === "mock" ? "connected" : "pending",
    })
    .returning();

  return row;
}

// ─── Read ────────────────────────────────────────────────────────────────────

export async function listConnections(
  orgId: string,
): Promise<IntegrationConnection[]> {
  return db
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.orgId, orgId),
        isNull(integrationConnections.archivedAt),
      ),
    )
    .orderBy(desc(integrationConnections.createdAt));
}

export async function getConnection(
  orgId: string,
  id: string,
): Promise<IntegrationConnection> {
  const [row] = await db
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.orgId, orgId),
        eq(integrationConnections.id, id),
      ),
    )
    .limit(1);
  if (!row) throw new NotFoundError("Integration connection", id);
  return row;
}

// ─── Update / archive ────────────────────────────────────────────────────────

export async function updateConnection(
  orgId: string,
  id: string,
  patch: ConnectionPatch,
): Promise<IntegrationConnection> {
  await getConnection(orgId, id);
  const [row] = await db
    .update(integrationConnections)
    .set(patch)
    .where(eq(integrationConnections.id, id))
    .returning();
  return row;
}

/** Soft-archive a connection (BR-SW-12: never hard-delete). */
export async function archiveConnection(orgId: string, id: string): Promise<void> {
  await getConnection(orgId, id);
  await db
    .update(integrationConnections)
    .set({ archivedAt: new Date(), status: "disabled" })
    .where(eq(integrationConnections.id, id));
}

// ─── Provider adapter factory ────────────────────────────────────────────────

function toProviderContext(conn: IntegrationConnection): ProviderContext {
  return {
    connection: conn,
    accessToken: conn.accessTokenEnc,
    refreshToken: conn.refreshTokenEnc,
  };
}

export function buildAdapter(conn: IntegrationConnection): CrmProviderAdapter {
  if (conn.authType === "mock") return createMockAdapter(toProviderContext(conn));
  return createHubSpotAdapter(toProviderContext(conn));
}

export function resetMockPortalFor(conn: IntegrationConnection): void {
  if (conn.authType === "mock") resetMockPortal(conn.id);
}

// ─── HubSpot OAuth2 (FR-CRM-01) ──────────────────────────────────────────────

export function oauthStartUrl(state: string): { ok: boolean; url: string | null; missingEnv?: string } {
  if (!HUBSPOT_CLIENT_ID || !HUBSPOT_CLIENT_SECRET) {
    return {
      ok: false,
      url: null,
      missingEnv: HUBSPOT_CLIENT_ID ? "HUBSPOT_CLIENT_SECRET" : "HUBSPOT_CLIENT_ID",
    };
  }
  const params = new URLSearchParams({
    client_id: HUBSPOT_CLIENT_ID!,
    redirect_uri: HUBSPOT_REDIRECT_URI,
    scope: "crm.objects.companies.read crm.objects.contacts.read oauth",
    state,
  });
  return {
    ok: true,
    url: `https://app.hubspot.com/oauth/authorize?${params.toString()}`,
  };
}

export interface TokenResult {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date;
  accountEmail: string | null;
  hubUrl: string | null;
}

export async function exchangeHubSpotCode(code: string): Promise<TokenResult> {
  if (!HUBSPOT_CLIENT_ID || !HUBSPOT_CLIENT_SECRET) {
    throw new Error("OAuth not configured: set HUBSPOT_CLIENT_ID + HUBSPOT_CLIENT_SECRET");
  }
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: HUBSPOT_CLIENT_ID,
    client_secret: HUBSPOT_CLIENT_SECRET,
    redirect_uri: HUBSPOT_REDIRECT_URI,
    code,
  });
  const res = await fetch("https://api.hubapi.com/oauth/v1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    throw new Error(`OAuth token exchange failed (${res.status})`);
  }
  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string | null;
    expires_in?: number | null;
    user?: string | null;
    hub_domain?: string | null;
  };
  const expiresIn = Number(json.expires_in ?? 3600);
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? null,
    expiresAt: new Date(Date.now() + expiresIn * 1000),
    accountEmail: json.user ?? null,
    hubUrl: json.hub_domain ?? null,
  };
}

export { HUBSPOT_CLIENT_ID, HUBSPOT_REDIRECT_URI };

export function sanitizeConnection(conn: IntegrationConnection): Partial<IntegrationConnection> {
  const { accessTokenEnc, refreshTokenEnc, ...safe } = conn;
  void accessTokenEnc;
  void refreshTokenEnc;
  const cfg: IntegrationConfig = conn.config ?? {};
  return { ...safe, config: cfg };
}