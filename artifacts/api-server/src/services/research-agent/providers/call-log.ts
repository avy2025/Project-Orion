/**
 * Provider Call Log — writes one row per provider call to the provider_call_log
 * table, replacing ad hoc console.log cost tracking (Phase 6).
 *
 * Import and call `logProviderCall` after each `routeProviderRequest` in the
 * engine; providers no longer log their own costs.
 */

import { db } from "@workspace/db";
import { providerCallLog } from "@workspace/db/schema";

export interface LogProviderCallInput {
  orgId: string;
  investigationId: string | null;
  providerName: string;
  callType: string;
  creditCost: number | null;
}

/**
 * Persist one provider call. Fail-silent by design — a logging failure must
 * never break the research session.
 */
export async function logProviderCall(input: LogProviderCallInput): Promise<void> {
  try {
    await db.insert(providerCallLog).values({
      orgId: input.orgId,
      investigationId: input.investigationId ?? null,
      providerName: input.providerName,
      callType: input.callType,
      creditCost: input.creditCost,
    });
  } catch (err) {
    console.error("[provider-call-log] failed to persist provider call:", err);
  }
}
