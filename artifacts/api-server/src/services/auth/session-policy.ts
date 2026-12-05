import {
  generateRefreshToken,
  hashRefreshToken,
} from "./tokens";

export interface RefreshTokenRecord {
  id: string;
  familyId: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export interface SessionIdentity {
  id: string;
  orgId: string;
  email: string;
  displayName: string;
  role: string;
}

export interface RefreshTokenTransaction {
  findByTokenHashForUpdate(hash: string): Promise<RefreshTokenRecord | null>;
  findActiveUser(userId: string, now: Date): Promise<SessionIdentity | null>;
  markUsed(id: string, at: Date): Promise<void>;
  revokeFamily(familyId: string, at: Date): Promise<void>;
  insert(record: Omit<RefreshTokenRecord, "id">): Promise<void>;
}

export interface RefreshTokenStore {
  transaction<T>(
    work: (transaction: RefreshTokenTransaction) => Promise<T>,
  ): Promise<T>;
}

export interface RotatedRefreshSession {
  refreshToken: string;
  familyId: string;
  expiresAt: Date;
  user: SessionIdentity;
}

export async function rotateRefreshToken(
  store: RefreshTokenStore,
  rawToken: string,
  now = new Date(),
): Promise<RotatedRefreshSession | null> {
  const nextRawToken = generateRefreshToken();
  const nextTokenHash = hashRefreshToken(nextRawToken);

  const result = await store.transaction(async (transaction) => {
    const current = await transaction.findByTokenHashForUpdate(
      hashRefreshToken(rawToken),
    );
    if (!current) return null;

    if (current.usedAt || current.revokedAt) {
      await transaction.revokeFamily(current.familyId, now);
      return null;
    }
    if (current.expiresAt.getTime() <= now.getTime()) {
      await transaction.revokeFamily(current.familyId, now);
      return null;
    }

    const user = await transaction.findActiveUser(current.userId, now);
    if (!user) {
      await transaction.revokeFamily(current.familyId, now);
      return null;
    }

    await transaction.markUsed(current.id, now);
    await transaction.insert({
      familyId: current.familyId,
      userId: current.userId,
      tokenHash: nextTokenHash,
      expiresAt: current.expiresAt,
      usedAt: null,
      revokedAt: null,
    });

    return {
      refreshToken: nextRawToken,
      familyId: current.familyId,
      expiresAt: current.expiresAt,
      user,
    };
  });

  return result;
}

export async function revokeRefreshTokenFamily(
  store: RefreshTokenStore,
  rawToken: string | undefined,
  now = new Date(),
): Promise<void> {
  if (!rawToken) return;

  await store.transaction(async (transaction) => {
    const record = await transaction.findByTokenHashForUpdate(
      hashRefreshToken(rawToken),
    );
    if (record) await transaction.revokeFamily(record.familyId, now);
  });
}

export interface InvitationState {
  email: string;
  tokenHash: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
}

export function isInvitationValid(
  invitation: InvitationState,
  rawToken: string,
  now = new Date(),
): boolean {
  return (
    invitation.tokenHash === hashRefreshToken(rawToken) &&
    invitation.acceptedAt === null &&
    invitation.revokedAt === null &&
    invitation.expiresAt.getTime() > now.getTime()
  );
}
