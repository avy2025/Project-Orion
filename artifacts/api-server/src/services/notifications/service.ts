/**
 * Notification Service (PRD §10.12, SRS §5.12 FR-NOT)
 *
 * Centralized in-app notification hub. Every notification-worthy event in the
 * platform calls `createNotification`; priority is assigned at creation time by
 * the emitting module (evidently-informed defaults live here so a caller that
 * fails to evaluate priority degrades to a safe `medium` — FR-NOT-01 exception
 * flow). The feed is org-scoped and optionally user-scoped; read state is
 * tracked for unread badges and mark-read actions.
 */

import { eq, and, or, desc, isNull, sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { notifications } from "@workspace/db/schema";
import { NotFoundError } from "../../middlewares/error-handler";

// ─── Types ──────────────────────────────────────────────────────────────────

export type NotificationType =
  | "buying_signal"
  | "campaign_reply"
  | "campaign_milestone"
  | "contradiction"
  | "agent_failure"
  | "research_complete"
  | "company_change"
  | "task_reminder"
  | "crm_conflict";

export type NotificationPriority =
  | "critical"
  | "high"
  | "medium"
  | "informational";

export interface CreateNotificationInput {
  orgId: string;
  userId?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  suggestedAction?: string | null;
  priority?: NotificationPriority;
  entityType?: string | null;
  entityId?: string | null;
  link?: string | null;
}

export interface NotificationView {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  suggestedAction: string | null;
  priority: NotificationPriority;
  entityType: string | null;
  entityId: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

const PRIORITY_ORDER: Record<NotificationPriority, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  informational: 1,
};

// ─── Create ─────────────────────────────────────────────────────────────────

/** Append a notification to the feed. Never throws on evaluation failure. */
export async function createNotification(
  input: CreateNotificationInput,
): Promise<NotificationView | null> {
  try {
    const priority: NotificationPriority = input.priority ?? "medium";
    const [row] = await db
      .insert(notifications)
      .values({
        orgId: input.orgId,
        userId: input.userId ?? null,
        type: input.type,
        title: input.title,
        body: input.body,
        suggestedAction: input.suggestedAction ?? null,
        priority,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        link: input.link ?? null,
      })
      .returning();
    return toView(row);
  } catch (err) {
    // The feed must never break the calling flow (notification is best-effort).
    console.error("[notifications] failed to create notification:", err);
    return null;
  }
}

// ─── List / read state ──────────────────────────────────────────────────────

/**
 * List the feed for an org, most-recent first, prioritized (FR-NOT-01).
 * Pass a userId to scope to that user's personal notifications +
 * org-wide (userId null) notifications.
 */
export async function listNotifications(
  orgId: string,
  userId?: string | null,
  opts: { unreadOnly?: boolean; limit?: number; offset?: number } = {},
): Promise<{ data: NotificationView[]; unread: number; total: number }> {
  const conditions = [
    eq(notifications.orgId, orgId),
    // FR-NOT-01: a user sees their own notifications AND org-wide ones.
    userId
      ? or(eq(notifications.userId, userId), isNull(notifications.userId))
      : undefined,
  ].filter(Boolean) as Parameters<typeof and>[0][];
  if (opts.unreadOnly) conditions.push(isNull(notifications.readAt));

  const limit = Math.min(opts.limit ?? 50, 100);
  const offset = Math.max(opts.offset ?? 0, 0);
  const rows = await db
    .select()
    .from(notifications)
    .where(and(...conditions))
    .orderBy(
      desc(
        sql`CASE ${notifications.priority} WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END`,
      ),
      desc(notifications.createdAt),
    )
    .limit(limit)
    .offset(offset);

  const [totalRow] = await db
    .select({ n: sql<number>`count(*)` })
    .from(notifications)
    .where(and(...conditions));

  const [unreadRow] = await db
    .select({ n: sql<number>`count(*)` })
    .from(notifications)
    .where(and(...conditions, isNull(notifications.readAt)));

  return {
    data: rows.map(toView),
    unread: Number(unreadRow?.n ?? 0),
    total: Number(totalRow?.n ?? 0),
  };
}

/** Count unread notifications for the badge. */
export async function countUnread(
  orgId: string,
  userId?: string | null,
): Promise<number> {
  const conditions = [
    eq(notifications.orgId, orgId),
    userId
      ? or(eq(notifications.userId, userId), isNull(notifications.userId))
      : undefined,
  ].filter(Boolean) as Parameters<typeof and>[0][];
  conditions.push(isNull(notifications.readAt));
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(notifications)
    .where(and(...conditions));
  return Number(row?.n ?? 0);
}

/** Mark a single notification read. */
export async function markRead(
  orgId: string,
  id: string,
  userId?: string | null,
): Promise<NotificationView> {
  const [row] = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.orgId, orgId), eq(notifications.id, id)))
    .limit(1);
  if (!row) throw new NotFoundError("Notification", id);
  if (row.userId && userId && row.userId !== userId) {
    throw new NotFoundError("Notification", id);
  }
  if (!row.readAt) {
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(eq(notifications.id, id));
  }
  return toView({ ...row, readAt: new Date() });
}

/** Mark every scoped notification read. */
export async function markAllRead(
  orgId: string,
  userId?: string | null,
): Promise<{ updated: number }> {
  const conditions = [
    eq(notifications.orgId, orgId),
    userId
      ? or(eq(notifications.userId, userId), isNull(notifications.userId))
      : undefined,
    isNull(notifications.readAt),
  ].filter(Boolean) as Parameters<typeof and>[0][];
  const res = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(...conditions));
  return { updated: res.rowCount ?? 0 };
}

// ─── Helpers ────────────────────────────────────────────────────────────────

export function priorityLabel(p: NotificationPriority): string {
  return p[0].toUpperCase() + p.slice(1);
}

export const priorityRank = (p: NotificationPriority): number =>
  PRIORITY_ORDER[p] ?? 2;

function toView(
  n: typeof notifications.$inferSelect,
): NotificationView {
  return {
    id: n.id,
    type: n.type as NotificationType,
    title: n.title,
    body: n.body,
    suggestedAction: n.suggestedAction,
    priority: (n.priority as NotificationPriority) ?? "medium",
    entityType: n.entityType,
    entityId: n.entityId,
    link: n.link,
    read: Boolean(n.readAt),
    createdAt: n.createdAt.toISOString(),
  };
}