/**
 * Admin Service (PRD §10.13, SRS §5.13 FR-ADM)
 *
 * Org-level administration: user & role management (FR-ADM-01), team
 * management (FR-ADM-02), organization settings incl. AI configuration
 * (FR-ADM-03), usage/health overview (FR-ADM-05), audit-log querying with
 * richer filters (FR-SEC-03), and configuration blueprints (FR-ADM-04).
 *
 * Every permission-sensitive write is audited via the central audit service;
 * role changes and config changes are audit-critical (blocked if the audit
 * write fails, per FR-SEC-03).
 */

import { eq, and, desc, sql, count, inArray, exists } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  users,
  teams,
  teamMembers,
  organizations,
  auditLogs,
  agentTasks,
  researchSessions,
  integrationSyncs,
  fieldConflicts,
  notifications,
  organizationBlueprints,
  userRoleEnum,
  type User,
  type Team,
} from "@workspace/db/schema";
import {
  ApiError,
  NotFoundError,
  BusinessRuleError,
} from "../../middlewares/error-handler";
import { writeCriticalAudit } from "../audit/service";

const ADMIN_ROLES = ["admin", "owner"] as const;

// ─── Users & Roles (FR-ADM-01) ───────────────────────────────────────────────

export interface AdminUserRow {
  id: string;
  email: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
  isLocked: boolean;
  archivedAt: string | null;
  lastActiveAt: string | null;
  teamCount: number;
}export async function listAdminUsers(orgId: string): Promise<AdminUserRow[]> {
  const rows = await db
    .select({
      user: users,
      lastActiveAt: sql<string>`(select max(${auditLogs.createdAt}) from ${auditLogs} where ${auditLogs.orgId} = ${orgId} and ${auditLogs.actorId} = ${users.id})`,
      teamCount: sql<number>`(select count(*) from ${teamMembers} where ${teamMembers.userId} = ${users.id})`,
    })
    .from(users)
    .where(eq(users.orgId, orgId))
    .orderBy(desc(users.createdAt));

  return rows.map((r) => ({
    id: r.user.id,
    email: r.user.email,
    displayName: r.user.displayName,
    role: r.user.role,
    avatarUrl: r.user.avatarUrl,
    isLocked: !!r.user.isLocked,
    archivedAt: r.user.archivedAt ? r.user.archivedAt.toISOString() : null,
    lastActiveAt: r.lastActiveAt ?? null,
    teamCount: Number(r.teamCount ?? 0),
  }));
}

const ROLE_LEVELS: Record<string, number> = {
  owner: 100,
  admin: 90,
  sales_manager: 70,
  marketing_manager: 70,
  revops: 70,
  csm: 60,
  compliance_officer: 60,
  ae: 50,
  sdr: 50,
  bdr: 50,
  research_analyst: 50,
  viewer: 10,
};

const VALID_ROLES = [
  "owner",
  "admin",
  "sales_manager",
  "marketing_manager",
  "revops",
  "csm",
  "compliance_officer",
  "ae",
  "sdr",
  "bdr",
  "research_analyst",
  "viewer",
];

/**
 * Change a user's role. Guards:
 *  - Only an owner may assign/revoke the owner role.
 *  - The last admin/owner cannot be demoted or removed (FR-ADM-01 exception).
 */
export async function updateUserRole(
  orgId: string,
  targetUserId: string,
  newRole: string,
  actorId: string,
  actorRole: string,
): Promise<User> {
  if (!VALID_ROLES.includes(newRole)) {
    throw new ApiError(400, "VALIDATION_ERROR", `Unknown role: ${newRole}`);
  }

  const [target] = await db
    .select()
    .from(users)
    .where(and(eq(users.orgId, orgId), eq(users.id, targetUserId)))
    .limit(1);
  if (!target) throw new NotFoundError("User", targetUserId);

  // Only owners can grant/revoke the owner role.
  if (newRole === "owner" || target.role === "owner") {
    if (actorRole !== "owner") {
      throw new BusinessRuleError(
        "Only the organization owner can assign or revoke the owner role.",
      );
    }
  }

  const [actorRow] = await db
    .select()
    .from(users)
    .where(and(eq(users.orgId, orgId), eq(users.id, actorId)))
    .limit(1);
  const actorLevel = actorRow ? (ROLE_LEVELS[actorRow.role] ?? 0) : 0;
  const targetLevel = ROLE_LEVELS[target.role] ?? 0;
  const newLevel = ROLE_LEVELS[newRole] ?? 0;

  // Cannot escalate someone to or above your own level.
  if (newLevel > actorLevel) {
    throw new BusinessRuleError("You cannot assign a role at or above your own.");
  }

  // Last-admin guard: never leave the org with zero admins/owners.
  if (ADMIN_ROLES.includes(target.role as any) && !ADMIN_ROLES.includes(newRole as any)) {
    const adminCount = await countAdmins(orgId);
    if (adminCount <= 1) {
      throw new BusinessRuleError(
        "Cannot demote the last admin/owner. Assign another admin first.",
      );
    }
  }

  const [updated] = await db
    .update(users)
    .set({ role: newRole as (typeof users.$inferInsert)["role"] })
    .where(and(eq(users.orgId, orgId), eq(users.id, targetUserId)))
    .returning();

  await writeCriticalAudit({
    orgId,
    actorId,
    actorType: "user",
    action: "permission_change",
    resourceType: "user",
    resourceId: target.id,
    summary: `Changed role of ${target.displayName} from ${target.role} to ${newRole}`,
    previousState: { role: target.role },
    details: { newRole },
    critical: true,
  });

  return updated;
}

async function countAdmins(orgId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(
      and(eq(users.orgId, orgId), inArray(users.role, ADMIN_ROLES as never)),
    );
  return Number(row?.n ?? 0);
}

// ─── Teams (FR-ADM-02) ──────────────────────────────────────────────────────

export interface AdminTeamRow {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  members: AdminUserRow[];
}

export async function listAdminTeams(orgId: string): Promise<AdminTeamRow[]> {
  const rows = await db
    .select({
      team: teams,
      memberCount: sql<number>`(select count(*) from ${teamMembers} where ${teamMembers.teamId} = ${teams.id})`,
    })
    .from(teams)
    .where(eq(teams.orgId, orgId))
    .orderBy(desc(teams.createdAt));

  const result: AdminTeamRow[] = [];
  for (const r of rows) {
    const memberRows = await db
      .select({ user: users })
      .from(teamMembers)
      .innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(eq(teamMembers.teamId, r.team.id), eq(users.orgId, orgId)));

    result.push({
      id: r.team.id,
      name: r.team.name,
      description: r.team.description,
      memberCount: Number(r.memberCount ?? 0),
      members: memberRows.map((m) => ({
        id: m.user.id,
        email: m.user.email,
        displayName: m.user.displayName,
        role: m.user.role,
        avatarUrl: m.user.avatarUrl,
        isLocked: !!m.user.isLocked,
        archivedAt: m.user.archivedAt ? m.user.archivedAt.toISOString() : null,
        lastActiveAt: null,
        teamCount: 0,
      })),
    });
  }
  return result;
}

export async function createTeam(
  orgId: string,
  actorId: string,
  input: { name: string; description?: string | null },
): Promise<Team> {
  const [row] = await db
    .insert(teams)
    .values({ orgId, name: input.name, description: input.description ?? null })
    .returning();

  await writeCriticalAudit({
    orgId,
    actorId,
    action: "create",
    resourceType: "team",
    resourceId: row.id,
    summary: `Created team: ${row.name}`,
    critical: true,
  });
  return row;
}

export async function addTeamMember(
  orgId: string,
  teamId: string,
  userId: string,
  actorId: string,
): Promise<void> {
  const [team] = await db
    .select()
    .from(teams)
    .where(and(eq(teams.orgId, orgId), eq(teams.id, teamId)))
    .limit(1);
  if (!team) throw new NotFoundError("Team", teamId);

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.orgId, orgId), eq(users.id, userId)))
    .limit(1);
  if (!user) throw new NotFoundError("User", userId);

  await db
    .insert(teamMembers)
    .values({ teamId, userId })
    .onConflictDoNothing();

  await writeCriticalAudit({
    orgId,
    actorId,
    action: "update",
    resourceType: "team",
    resourceId: teamId,
    summary: `Added ${user.displayName} to team ${team.name}`,
    critical: true,
  });
}

export async function removeTeamMember(
  orgId: string,
  teamId: string,
  userId: string,
  actorId: string,
): Promise<void> {
  const [link] = await db
    .select({ teamName: teams.name })
    .from(teamMembers)
    .innerJoin(teams, eq(teams.id, teamMembers.teamId))
    .innerJoin(users, eq(users.id, teamMembers.userId))
    .where(
      and(
        eq(teamMembers.teamId, teamId),
        eq(teamMembers.userId, userId),
        eq(teams.orgId, orgId),
        eq(users.orgId, orgId),
      ),
    )
    .limit(1);
  if (!link) throw new NotFoundError("Team member", userId);

  const deleted = await db
    .delete(teamMembers)
    .where(
      and(
        eq(teamMembers.teamId, teamId),
        eq(teamMembers.userId, userId),
        exists(
          db
            .select({ id: teams.id })
            .from(teams)
            .where(
              and(eq(teams.id, teamMembers.teamId), eq(teams.orgId, orgId)),
            ),
        ),
        exists(
          db
            .select({ id: users.id })
            .from(users)
            .where(
              and(eq(users.id, teamMembers.userId), eq(users.orgId, orgId)),
            ),
        ),
      ),
    )
    .returning({ id: teamMembers.id });
  if (deleted.length === 0) throw new NotFoundError("Team member", userId);

  await writeCriticalAudit({
    orgId,
    actorId,
    action: "update",
    resourceType: "team",
    resourceId: teamId,
    summary: `Removed user ${userId} from team ${link.teamName}`,
    critical: true,
  });
}

// ─── Organization Settings (FR-ADM-03) ──────────────────────────────────────

export interface OrgSettings {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  logoUrl: string | null;
  maxUsers: number;
  ssoEnabled: boolean;
  aiConfig: {
    enabledAgents: string[];
    autoSendPolicy: "manual" | "low_risk_auto" | "full_auto";
    autoApproveKnowledgeCategories: string[];
  } | null;
}

export async function getOrgSettings(orgId: string): Promise<OrgSettings> {
  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.id, orgId))
    .limit(1);
  if (!org) throw new NotFoundError("Organization", orgId);

  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    domain: org.domain,
    logoUrl: org.logoUrl,
    maxUsers: Number(org.maxUsers ?? 50),
    ssoEnabled: org.ssoEnabled ?? false,
    aiConfig: org.aiConfig ?? null,
  };
}

export async function updateOrgSettings(
  orgId: string,
  actorId: string,
  patch: {
    name?: string;
    logoUrl?: string | null;
    maxUsers?: number;
    aiConfig?: {
      enabledAgents?: string[];
      autoSendPolicy?: "manual" | "low_risk_auto" | "full_auto";
      autoApproveKnowledgeCategories?: string[];
    };
  },
): Promise<OrgSettings> {
  const before = await getOrgSettings(orgId);

  const set: Record<string, unknown> = {};
  if (patch.name !== undefined) set["name"] = patch.name;
  if (patch.logoUrl !== undefined) set["logoUrl"] = patch.logoUrl;
  if (patch.maxUsers !== undefined) {
    if (patch.maxUsers < 1 || patch.maxUsers > 100_000) {
      throw new ApiError(400, "VALIDATION_ERROR", "maxUsers out of range");
    }
    set["maxUsers"] = String(patch.maxUsers);
  }
  if (patch.aiConfig !== undefined) {
    set["aiConfig"] = {
      enabledAgents: patch.aiConfig.enabledAgents ?? before.aiConfig?.enabledAgents ?? [],
      autoSendPolicy: patch.aiConfig.autoSendPolicy ?? before.aiConfig?.autoSendPolicy ?? "manual",
      autoApproveKnowledgeCategories:
        patch.aiConfig.autoApproveKnowledgeCategories ??
        before.aiConfig?.autoApproveKnowledgeCategories ??
        [],
    };
  }

  if (Object.keys(set).length > 0) {
    await db.update(organizations).set(set).where(eq(organizations.id, orgId));
  }

  await writeCriticalAudit({
    orgId,
    actorId,
    action: "config_change",
    resourceType: "organization",
    resourceId: orgId,
    summary: "Updated organization settings",
    previousState: {
      name: before.name,
      aiConfig: before.aiConfig,
      maxUsers: before.maxUsers,
    },
    details: patch,
    critical: true,
  });

  return getOrgSettings(orgId);
}

// ─── Usage / Health Overview (FR-ADM-05) ────────────────────────────────────

export async function getUsageOverview(orgId: string) {
  const [
    userCount,
    activeUsers,
    researchCount,
    agentTaskCount,
    syncCount,
    totalConflicts,
    openConflicts,
    unreadNotif,
    auditCount,
  ] = await Promise.all([
    db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.orgId, orgId), sql`${users.archivedAt} is null`)),
    db
      .select({ n: count() })
      .from(users)
      .where(
        and(
          eq(users.orgId, orgId),
          sql`${users.createdAt} > now() - interval '30 days'`,
        ),
      ),
    db
      .select({ n: count() })
      .from(researchSessions)
      .where(eq(researchSessions.orgId, orgId)),
    db
      .select({ n: count() })
      .from(agentTasks)
      .where(eq(agentTasks.orgId, orgId)),
    db
      .select({ n: count() })
      .from(integrationSyncs)
      .where(eq(integrationSyncs.orgId, orgId)),
    db
      .select({ n: count() })
      .from(fieldConflicts)
      .where(eq(fieldConflicts.orgId, orgId)),
    db
      .select({ n: count() })
      .from(fieldConflicts)
      .where(and(eq(fieldConflicts.orgId, orgId), eq(fieldConflicts.status, "open"))),
    db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.orgId, orgId), sql`${notifications.readAt} is null`)),
    db
      .select({ n: count() })
      .from(auditLogs)
      .where(eq(auditLogs.orgId, orgId)),
  ]);

  return {
    users: {
      total: Number(userCount[0]?.n ?? 0),
      active30d: Number(activeUsers[0]?.n ?? 0),
      roles: await roleDistribution(orgId),
    },
    ai: {
      researchSessions: Number(researchCount[0]?.n ?? 0),
      agentTasks: Number(agentTaskCount[0]?.n ?? 0),
      estimatedCostUsd: null,
    },
    integrations: {
      totalSyncs: Number(syncCount[0]?.n ?? 0),
      totalConflicts: Number(totalConflicts[0]?.n ?? 0),
      openConflicts: Number(openConflicts[0]?.n ?? 0),
    },
    notifications: {
      unread: Number(unreadNotif[0]?.n ?? 0),
    },
    audit: {
      totalEvents: Number(auditCount[0]?.n ?? 0),
    },
  };
}

async function roleDistribution(
  orgId: string,
): Promise<Record<string, number>> {
  const rows = await db
    .select({ role: users.role, n: count() })
    .from(users)
    .where(eq(users.orgId, orgId))
    .groupBy(users.role);
  const out: Record<string, number> = {};
  for (const r of rows) out[r.role] = Number(r.n);
  return out;
}

// ─── Audit log querying (FR-SEC-03) ────────────────────────────────────────

export interface AuditLogFilters {
  limit?: number;
  offset?: number;
  resourceType?: string;
  action?: string;
  actorId?: string;
  actorType?: string;
  from?: string;
  to?: string;
  search?: string;
}

export async function queryAuditLogs(orgId: string, f: AuditLogFilters) {
  const limit = Math.min(f.limit ?? 50, 100);
  const offset = f.offset ?? 0;
  const conditions = [eq(auditLogs.orgId, orgId)];

  if (f.resourceType) conditions.push(eq(auditLogs.resourceType, f.resourceType));
  if (f.action) conditions.push(eq(auditLogs.action, f.action as never));
  if (f.actorId) conditions.push(eq(auditLogs.actorId, f.actorId));
  if (f.actorType) conditions.push(eq(auditLogs.actorType, f.actorType));
  if (f.from) conditions.push(sql`${auditLogs.createdAt} >= ${new Date(f.from)}`);
  if (f.to) conditions.push(sql`${auditLogs.createdAt} <= ${new Date(f.to)}`);
  if (f.search) {
    conditions.push(
      sql`(${auditLogs.summary} ilike ${"%" + f.search + "%"} or ${auditLogs.resourceType} ilike ${"%" + f.search + "%"})`,
    );
  }

  const [data, countResult] = await Promise.all([
    db
      .select()
      .from(auditLogs)
      .where(and(...conditions))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({ n: count() })
      .from(auditLogs)
      .where(and(...conditions)),
  ]);

  return {
    data,
    pagination: {
      total: Number(countResult[0]?.n ?? 0),
      limit,
      offset,
      hasMore: offset + data.length < Number(countResult[0]?.n ?? 0),
    },
  };
}

// ─── Blueprints (FR-ADM-04) ─────────────────────────────────────────────────

export async function listBlueprints(orgId: string) {
  return db
    .select()
    .from(organizationBlueprints)
    .where(and(eq(organizationBlueprints.orgId, orgId), sql`${organizationBlueprints.archivedAt} is null`))
    .orderBy(desc(organizationBlueprints.createdAt));
}

export async function saveBlueprint(
  orgId: string,
  actorId: string,
  input: { name: string; description?: string | null },
) {
  const settings = await getOrgSettings(orgId);

  const config = {
    savedAt: new Date().toISOString(),
    orgName: settings.name,
    domain: settings.domain,
    maxUsers: settings.maxUsers,
    ssoEnabled: settings.ssoEnabled,
    aiConfig: settings.aiConfig,
  };

  const [row] = await db
    .insert(organizationBlueprints)
    .values({
      orgId,
      name: input.name,
      description: input.description ?? null,
      config,
      createdBy: actorId,
    })
    .returning();

  await writeCriticalAudit({
    orgId,
    actorId,
    action: "create",
    resourceType: "organization_blueprint",
    resourceId: row.id,
    summary: `Saved configuration blueprint: ${row.name}`,
    details: config,
    critical: true,
  });

  return row;
}

export async function deployBlueprint(
  orgId: string,
  blueprintId: string,
  actorId: string,
) {
  const [bp] = await db
    .select()
    .from(organizationBlueprints)
    .where(and(eq(organizationBlueprints.orgId, orgId), eq(organizationBlueprints.id, blueprintId)))
    .limit(1);
  if (!bp) throw new NotFoundError("OrganizationBlueprint", blueprintId);

  const config = bp.config as {
    aiConfig?: {
      autoSendPolicy?: string;
      enabledAgents?: string[];
      autoApproveKnowledgeCategories?: string[];
    };
    maxUsers?: number;
    domain?: string | null;
    ssoEnabled?: boolean;
  };

  const newSettings: Record<string, unknown> = {};
  if (config?.maxUsers !== undefined) newSettings["maxUsers"] = String(config.maxUsers);
  if (config?.domain !== undefined) newSettings["domain"] = config.domain;
  if (config?.ssoEnabled !== undefined) newSettings["ssoEnabled"] = config.ssoEnabled;
  if (config?.aiConfig !== undefined) {
    newSettings["aiConfig"] = {
      enabledAgents: config.aiConfig.enabledAgents ?? [],
      autoSendPolicy: config.aiConfig.autoSendPolicy ?? "manual",
      autoApproveKnowledgeCategories: config.aiConfig.autoApproveKnowledgeCategories ?? [],
    };
  }

  if (Object.keys(newSettings).length > 0) {
    await db.update(organizations).set(newSettings).where(eq(organizations.id, orgId));
  }

  await db
    .update(organizationBlueprints)
    .set({ deployedAt: new Date() })
    .where(eq(organizationBlueprints.id, blueprintId));

  await writeCriticalAudit({
    orgId,
    actorId,
    action: "config_change",
    resourceType: "organization_blueprint",
    resourceId: bp.id,
    summary: `Deployed configuration blueprint: ${bp.name}`,
    previousState: {},
    details: { deployed: true },
    critical: true,
  });

  return { ok: true, blueprintId: bp.id, name: bp.name, settings: await getOrgSettings(orgId) };
}