/**
 * Central Audit Service (FR-SEC-03, SRS §14.6–14.7)
 *
 * Single, tamper-evident write path for all significant activity. Every
 * mutating route/service writes an audit row through this service instead of
 * inserting into `audit_logs` directly.
 *
 * Semantics:
 *   - `standard`  — audit-write failure is logged, action may continue.
 *   - `critical`  — the audit record is mandatory; a failed write ABORTS the
 *     triggering action (FR-SEC-03: "Audit-critical actions must not proceed
 *     if the audit write fails"). Use for permission changes, config changes,
 *     approval decisions, and security-sensitive writes.
 */

import { db } from "@workspace/db";
import { auditLogs } from "@workspace/db/schema";
import type { Request } from "express";
import { logger } from "../../lib/logger";

export interface WriteAuditInput {
  orgId: string;
  actorId: string | null;
  actorType?: "user" | "agent" | "system";
  actorIp?: string | null;
  action:
    | "create"
    | "update"
    | "archive"
    | "restore"
    | "merge"
    | "approve"
    | "reject"
    | "login"
    | "logout"
    | "permission_change"
    | "config_change"
    | "sync"
    | "export";
  resourceType: string;
  resourceId: string;
  summary?: string | null;
  details?: Record<string, unknown> | null;
  previousState?: Record<string, unknown> | null;
  /** critical = audit-write failure blocks the triggering action (FR-SEC-03) */
  critical?: boolean;
}

/** Derive actor identity from an authenticated Express request. */
export function actorFromRequest(req: Request): {
  actorId: string | null;
  actorType: "user" | "agent" | "system";
  actorIp: string | null;
} {
  const user = (req as any).user;
  return {
    actorId: user?.id ?? null,
    actorType: (req as any).actorType ?? (user ? "user" : "system"),
    actorIp: req.ip ?? null,
  };
}

/**
 * Write an audit record. Throws when `critical` and the write fails so the
 * caller can abort the triggering action (FR-SEC-03).
 */
export async function writeAudit(input: WriteAuditInput): Promise<void> {
  const row = {
    orgId: input.orgId,
    actorId: input.actorId ?? "system",
    actorType: input.actorType ?? (input.actorId ? "user" : "system"),
    actorIp: input.actorIp ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    summary: input.summary ?? null,
    details: (input.details as any) ?? null,
    previousState: (input.previousState as any) ?? null,
  };

  try {
    await db.insert(auditLogs).values(row);
  } catch (err) {
    if (input.critical) {
      logger.error({ err, ...row }, "AUDIT_CRITICAL_WRITE_FAILED — aborting action");
      throw err;
    }
    logger.error({ err, ...row }, "AUDIT_WRITE_FAILED — continuing (non-critical)");
  }
}

/** Shorthand for a critical audit write (throws on failure). */
export async function writeCriticalAudit(
  input: WriteAuditInput,
): Promise<void> {
  await writeAudit({ ...input, critical: true });
}
