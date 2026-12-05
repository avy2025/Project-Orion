/**
 * Users & Teams
 *
 * Users belong to an organization and have a role (SRS §14.3).
 * Teams group users for dashboard/workspace scoping (FR-ADM-02).
 * A user may belong to multiple teams (many-to-many via team_members).
 */

import {
  pgTable,
  text,
  varchar,
  boolean,
  integer,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { pk, fk, timestamps, softDelete, userRoleEnum } from "./helpers";
import { organizations } from "./organizations";

// ─── Users ──────────────────────────────────────────────────────────────────

export const users = pgTable(
  "users",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),

    email: varchar("email", { length: 320 }).notNull(),
    displayName: text("display_name").notNull(),
    avatarUrl: text("avatar_url"),

    /** Hashed password — null when SSO-only (FR-SEC-01) */
    passwordHash: text("password_hash"),

    /** SRS §14.3 — role within the organization */
    role: userRoleEnum("role").notNull().default("viewer"),

    /** OAuth / OIDC subject identifier from the IdP */
    externalId: varchar("external_id", { length: 255 }),

    /** Failed login attempt counter for lockout policy (SRS §14.1) */
    failedLoginAttempts: integer("failed_login_attempts").default(0),
    isLocked: boolean("is_locked").default(false),
    lockoutUntil: timestamp("lockout_until", { withTimezone: true }),

    /** Notification preferences (FR-NOT-02) */
    notificationPreferences: text("notification_preferences"), // JSON string

    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex("users_org_email_idx").on(table.orgId, table.email),
  ],
);

// ─── Teams ──────────────────────────────────────────────────────────────────

export const teams = pgTable("teams", {
  id: pk(),
  orgId: fk("org_id").references(() => organizations.id),
  name: text("name").notNull(),
  description: text("description"),

  /** Default dashboard layout for this team (FR-ADM-02) */
  defaultDashboardConfig: text("default_dashboard_config"), // JSON string

  ...timestamps,
  ...softDelete,
});

// ─── Team Members (many-to-many) ────────────────────────────────────────────

export const teamMembers = pgTable(
  "team_members",
  {
    id: pk(),
    teamId: fk("team_id").references(() => teams.id),
    userId: fk("user_id").references(() => users.id),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("team_members_unique_idx").on(table.teamId, table.userId),
  ],
);

// ─── Zod Schemas ────────────────────────────────────────────────────────────

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
  failedLoginAttempts: true,
  isLocked: true,
});

export const selectUserSchema = createSelectSchema(users);

export const insertTeamSchema = createInsertSchema(teams).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
});

export const selectTeamSchema = createSelectSchema(teams);

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertTeam = z.infer<typeof insertTeamSchema>;
export type Team = typeof teams.$inferSelect;
