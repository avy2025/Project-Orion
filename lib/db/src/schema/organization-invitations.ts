/** Single-use, expiring invitations for joining an existing organization. */

import {
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { fk, pk } from "./helpers";
import { organizations } from "./organizations";
import { users } from "./users";

export const organizationInvitations = pgTable(
  "organization_invitations",
  {
    id: pk(),
    orgId: fk("org_id").references(() => organizations.id),
    invitedBy: fk("invited_by").references(() => users.id),
    email: varchar("email", { length: 320 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("org_invitations_token_hash_idx").on(table.tokenHash),
    index("org_invitations_org_email_idx").on(table.orgId, table.email),
  ],
);

export type OrganizationInvitation =
  typeof organizationInvitations.$inferSelect;
