/**
 * Rotating refresh-token records. Each row represents one token in a session
 * family so reuse of a consumed token can revoke the entire family.
 */

import {
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { pk, fk } from "./helpers";
import { users } from "./users";

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: pk(),
    familyId: varchar("family_id", { length: 36 }).notNull(),
    userId: fk("user_id").references(() => users.id),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("auth_sessions_token_hash_idx").on(table.tokenHash),
    index("auth_sessions_family_idx").on(table.familyId),
    index("auth_sessions_user_idx").on(table.userId),
  ],
);

export type AuthSession = typeof authSessions.$inferSelect;
