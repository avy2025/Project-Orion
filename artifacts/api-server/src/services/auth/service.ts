import crypto from "node:crypto";
import { and, eq, gt, isNull, lte, or } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  authSessions,
  organizationInvitations,
  organizations,
  users,
} from "@workspace/db/schema";
import { ApiError, BusinessRuleError } from "../../middlewares/error-handler";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_MS,
  createAccessToken,
  generateRefreshToken,
  hashPassword,
  hashRefreshToken,
  normalizeEmail,
  normalizeOrgSlug,
  verifyPassword,
  type TokenUser,
} from "./tokens";
import {
  isInvitationValid,
  revokeRefreshTokenFamily,
  rotateRefreshToken,
  type RefreshTokenStore,
} from "./session-policy";
import {
  isTemporarilyLocked,
  nextFailedLoginState,
} from "./policies";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthenticatedUser {
  id: string;
  orgId: string;
  email: string;
  displayName: string;
  role: string;
}

export interface IssuedCredentials {
  user: AuthenticatedUser;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

function authFailure(): ApiError {
  return new ApiError(
    401,
    "UNAUTHENTICATED",
    "Invalid organization, email, or password.",
  );
}

function invalidInvitation(): ApiError {
  return new ApiError(
    400,
    "VALIDATION_ERROR",
    "Invitation is invalid, expired, or already used.",
  );
}

function duplicateRegistration(): ApiError {
  return new BusinessRuleError(
    "Organization or account details are already in use.",
  );
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}

function publicUser(user: typeof users.$inferSelect): AuthenticatedUser {
  return {
    id: user.id,
    orgId: user.orgId,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}

function tokenUser(
  user: AuthenticatedUser,
  sessionId: string,
): TokenUser {
  return { ...user, sessionId };
}

const refreshStore: RefreshTokenStore = {
  transaction: (work) =>
    db.transaction((tx) =>
      work({
        findByTokenHashForUpdate: async (hash) => {
          const [row] = await tx
            .select()
            .from(authSessions)
            .where(eq(authSessions.tokenHash, hash))
            .for("update")
            .limit(1);
          return row ?? null;
        },
        findActiveUser: async (userId, now) => {
          const [row] = await tx
            .select({ user: users })
            .from(users)
            .innerJoin(organizations, eq(organizations.id, users.orgId))
            .where(
              and(
                eq(users.id, userId),
                eq(users.isLocked, false),
                isNull(users.archivedAt),
                isNull(organizations.archivedAt),
                or(isNull(users.lockoutUntil), lte(users.lockoutUntil, now)),
              ),
            )
            .limit(1);
          return row ? publicUser(row.user) : null;
        },
        markUsed: async (id, at) => {
          await tx
            .update(authSessions)
            .set({ usedAt: at })
            .where(and(eq(authSessions.id, id), isNull(authSessions.usedAt)));
        },
        revokeFamily: async (familyId, at) => {
          await tx
            .update(authSessions)
            .set({ revokedAt: at })
            .where(
              and(
                eq(authSessions.familyId, familyId),
                isNull(authSessions.revokedAt),
              ),
            );
        },
        insert: async (record) => {
          await tx.insert(authSessions).values(record);
        },
      }),
  ),
};

async function createCredentials(
  user: AuthenticatedUser,
  sessionId: string,
  refreshToken: string,
  refreshExpiresAt: Date,
): Promise<IssuedCredentials> {
  return {
    user,
    accessToken: createAccessToken(
      tokenUser(user, sessionId),
      sessionId,
      { expiresInSeconds: ACCESS_TOKEN_TTL_SECONDS },
    ),
    refreshToken,
    refreshExpiresAt,
  };
}

function createSessionValues(
  userId: string,
  familyId: string,
  refreshToken: string,
  expiresAt: Date,
) {
  return {
    familyId,
    userId,
    tokenHash: hashRefreshToken(refreshToken),
    expiresAt,
  };
}

export async function registerOrganizationOwner(input: {
  organizationName: string;
  organizationSlug: string;
  email: string;
  displayName: string;
  password: string;
}): Promise<IssuedCredentials> {
  const passwordHash = await hashPassword(input.password);
  const refreshToken = generateRefreshToken();
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const refreshExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

  try {
    const user = await db.transaction(async (tx) => {
      const [organization] = await tx
        .insert(organizations)
        .values({
          name: input.organizationName.trim(),
          slug: normalizeOrgSlug(input.organizationSlug),
        })
        .returning({ id: organizations.id });
      if (!organization) throw new Error("Organization creation failed.");

      const [createdUser] = await tx
        .insert(users)
        .values({
          orgId: organization.id,
          email: normalizeEmail(input.email),
          displayName: input.displayName.trim(),
          passwordHash,
          role: "owner",
        })
        .returning();
      if (!createdUser) throw new Error("Owner creation failed.");

      await tx.insert(authSessions).values(
        createSessionValues(
          createdUser.id,
          sessionId,
          refreshToken,
          refreshExpiresAt,
        ),
      );
      return publicUser(createdUser);
    });

    return createCredentials(user, sessionId, refreshToken, refreshExpiresAt);
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateRegistration();
    throw error;
  }
}

async function recordFailedLogin(userId: string, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select({
        failedLoginAttempts: users.failedLoginAttempts,
        lockoutUntil: users.lockoutUntil,
        isLocked: users.isLocked,
      })
      .from(users)
      .where(eq(users.id, userId))
      .for("update")
      .limit(1);
    if (
      !current ||
      current.isLocked ||
      isTemporarilyLocked(current.lockoutUntil, now)
    ) {
      return;
    }

    const next = nextFailedLoginState(
      current.failedLoginAttempts,
      current.lockoutUntil,
      now,
    );
    await tx
      .update(users)
      .set(next)
      .where(eq(users.id, userId));
  });
}

export async function login(input: {
  organizationSlug: string;
  email: string;
  password: string;
}): Promise<IssuedCredentials> {
  const email = normalizeEmail(input.email);
  const organizationSlug = normalizeOrgSlug(input.organizationSlug);
  const [row] = await db
    .select({ user: users })
    .from(users)
    .innerJoin(organizations, eq(organizations.id, users.orgId))
    .where(
      and(
        eq(organizations.slug, organizationSlug),
        eq(users.email, email),
        isNull(organizations.archivedAt),
      ),
    )
    .limit(1);

  const candidateHash = row?.user.passwordHash ?? (await dummyPasswordHash());
  const passwordMatches = await verifyPassword(input.password, candidateHash);
  const now = new Date();
  if (
    !row ||
    !passwordMatches ||
    row.user.isLocked ||
    row.user.archivedAt ||
    isTemporarilyLocked(row.user.lockoutUntil, now)
  ) {
    if (
      row &&
      !row.user.isLocked &&
      !row.user.archivedAt &&
      !isTemporarilyLocked(row.user.lockoutUntil, now)
    ) {
      await recordFailedLogin(row.user.id, now);
    }
    throw authFailure();
  }

  const refreshToken = generateRefreshToken();
  const sessionId = crypto.randomUUID();
  const refreshExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
  const currentUser = await db.transaction(async (tx) => {
    const [fresh] = await tx
      .select({ user: users, org: organizations })
      .from(users)
      .innerJoin(organizations, eq(organizations.id, users.orgId))
      .where(eq(users.id, row.user.id))
      .for("update")
      .limit(1);

    if (
      !fresh ||
      fresh.user.isLocked ||
      fresh.user.archivedAt ||
      fresh.org.archivedAt ||
      isTemporarilyLocked(fresh.user.lockoutUntil, now)
    ) {
      throw authFailure();
    }

    const [updatedUser] = await tx
      .update(users)
      .set({ failedLoginAttempts: 0, lockoutUntil: null })
      .where(eq(users.id, fresh.user.id))
      .returning();
    if (!updatedUser) throw authFailure();

    await tx
      .insert(authSessions)
      .values(
        createSessionValues(
          updatedUser.id,
          sessionId,
          refreshToken,
          refreshExpiresAt,
        ),
      );
    return publicUser(updatedUser);
  });

  return createCredentials(
    currentUser,
    sessionId,
    refreshToken,
    refreshExpiresAt,
  );
}

let dummyHashPromise: Promise<string> | undefined;
function dummyPasswordHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(crypto.randomBytes(32).toString("hex"));
  return dummyHashPromise;
}

export async function refreshSession(
  refreshToken: string | undefined,
): Promise<IssuedCredentials> {
  if (!refreshToken) throw authFailure();

  const rotated = await rotateRefreshToken(refreshStore, refreshToken);
  if (!rotated) throw authFailure();

  return createCredentials(
    rotated.user,
    rotated.familyId,
    rotated.refreshToken,
    rotated.expiresAt,
  );
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  await revokeRefreshTokenFamily(refreshStore, refreshToken);
}

export async function createOrganizationInvitation(
  orgId: string,
  invitedBy: string,
  emailAddress: string,
): Promise<{ id: string; email: string; token: string; expiresAt: Date }> {
  const email = normalizeEmail(emailAddress);
  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.orgId, orgId), eq(users.email, email)))
    .limit(1);
  if (existingUser) {
    throw new BusinessRuleError("An account already exists for that email.");
  }

  const token = generateRefreshToken();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  const [invitation] = await db
    .insert(organizationInvitations)
    .values({
      orgId,
      invitedBy,
      email,
      tokenHash: hashRefreshToken(token),
      expiresAt,
    })
    .returning({
      id: organizationInvitations.id,
      email: organizationInvitations.email,
      expiresAt: organizationInvitations.expiresAt,
    });

  if (!invitation) throw new Error("Invitation creation failed.");
  return { ...invitation, token };
}

export async function acceptOrganizationInvitation(input: {
  token: string;
  displayName: string;
  password: string;
}): Promise<IssuedCredentials> {
  const passwordHash = await hashPassword(input.password);
  const refreshToken = generateRefreshToken();
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const refreshExpiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);

  const result = await db.transaction(async (tx) => {
    const [invitation] = await tx
      .select()
      .from(organizationInvitations)
      .where(
        eq(
          organizationInvitations.tokenHash,
          hashRefreshToken(input.token),
        ),
      )
      .for("update")
      .limit(1);

    if (
      !invitation ||
      !isInvitationValid(invitation, input.token, now)
    ) {
      throw invalidInvitation();
    }

    const [organization] = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          eq(organizations.id, invitation.orgId),
          isNull(organizations.archivedAt),
        ),
      )
      .limit(1);
    if (!organization) throw invalidInvitation();

    const [existingUser] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.orgId, invitation.orgId),
          eq(users.email, normalizeEmail(invitation.email)),
        ),
      )
      .limit(1);
    if (existingUser) throw invalidInvitation();

    const [createdUser] = await tx
      .insert(users)
      .values({
        orgId: invitation.orgId,
        email: normalizeEmail(invitation.email),
        displayName: input.displayName.trim(),
        passwordHash,
        role: "viewer",
      })
      .returning();
    if (!createdUser) throw invalidInvitation();

    await tx
      .update(organizationInvitations)
      .set({ acceptedAt: now })
      .where(
        and(
          eq(organizationInvitations.id, invitation.id),
          isNull(organizationInvitations.acceptedAt),
          isNull(organizationInvitations.revokedAt),
          gt(organizationInvitations.expiresAt, now),
        ),
      );
    await tx.insert(authSessions).values(
      createSessionValues(
        createdUser.id,
        sessionId,
        refreshToken,
        refreshExpiresAt,
      ),
    );
    return publicUser(createdUser);
  });

  return createCredentials(
    result,
    sessionId,
    refreshToken,
    refreshExpiresAt,
  );
}

export async function validateRefreshSession(
  sessionId: string,
  userId: string,
  orgId: string,
  now = new Date(),
): Promise<AuthenticatedUser | null> {
  const [row] = await db
    .select({ user: users })
    .from(authSessions)
    .innerJoin(users, eq(users.id, authSessions.userId))
    .innerJoin(organizations, eq(organizations.id, users.orgId))
    .where(
      and(
        eq(authSessions.familyId, sessionId),
        eq(authSessions.userId, userId),
        eq(users.orgId, orgId),
        eq(users.isLocked, false),
        isNull(users.archivedAt),
        isNull(organizations.archivedAt),
        isNull(authSessions.usedAt),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, now),
        or(isNull(users.lockoutUntil), lte(users.lockoutUntil, now)),
      ),
    )
    .limit(1);

  return row ? publicUser(row.user) : null;
}
