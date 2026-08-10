/**
 * Scheduled Sync Scheduler (SRS §5.8 FR-CRM-02)
 *
 * Periodically scans `integration_connections` rows that are connected and set
 * to `syncMode = scheduled`, and runs a sync when their `lastSyncAt` + interval
 * is due. Concurrency is safe: the engine's per-connection guard rejects
 * overlapping runs. The loop is best-effort and never throws to the caller.
 */

import { eq, and, isNull } from "drizzle-orm";
import { db } from "@workspace/db";
import { integrationConnections } from "@workspace/db/schema";
import { runSync } from "./engine";
import { logger } from "../../lib/logger";

const CHECK_EVERY_MS = 30_000;
let timer: NodeJS.Timeout | null = null;

export async function tickScheduledSyncs(): Promise<void> {
  let rows: typeof integrationConnections.$inferSelect[] = [];
  try {
    rows = await db
      .select()
      .from(integrationConnections)
      .where(
        and(
          eq(integrationConnections.syncMode, "scheduled"),
          eq(integrationConnections.status, "connected"),
          isNull(integrationConnections.archivedAt),
        ),
      );
  } catch (err) {
    logger.error({ err }, "Scheduler: failed to load scheduled connections");
    return;
  }

  const now = Date.now();
  for (const conn of rows) {
    const intervalMs = Math.max(1, conn.syncIntervalMinutes ?? 15) * 60_000;
    const dueMs = (conn.lastSyncAt?.getTime() ?? 0) + intervalMs;
    if (now < dueMs) continue;
    try {
      await runSync(conn.orgId, conn.id, "scheduled");
      logger.info({ connectionId: conn.id }, "Scheduler: scheduled sync complete");
    } catch (err) {
      logger.error({ connectionId: conn.id, err }, "Scheduler: scheduled sync failed");
    }
  }
}

/** Idempotent start — call once from the server bootstrap. */
export function startSyncScheduler(): void {
  if (timer) return;
  timer = setInterval(() => void tickScheduledSyncs(), CHECK_EVERY_MS);
  timer.unref?.();
  logger.info("Integration scheduler started");
}

export function stopSyncScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}