import { test } from "node:test";
import assert from "node:assert/strict";
import { authorize } from "../src/middlewares/rbac";
import {
  generateRefreshToken,
  hashPassword,
  hashRefreshToken,
  verifyAccessToken,
  verifyPassword,
  createAccessToken,
} from "../src/services/auth/tokens";
import {
  isInvitationValid,
  revokeRefreshTokenFamily,
  rotateRefreshToken,
  type RefreshTokenRecord,
  type RefreshTokenStore,
  type RefreshTokenTransaction,
  type SessionIdentity,
} from "../src/services/auth/session-policy";
import {
  FixedWindowRateLimiter,
  isTemporarilyLocked,
  isTrustedOrigin,
  nextFailedLoginState,
} from "../src/services/auth/policies";

const now = new Date("2026-01-01T00:00:00.000Z");
const identity = {
  id: "user-1",
  orgId: "org-1",
  email: "owner@example.test",
  displayName: "Owner",
  role: "owner",
};

class MemoryRefreshStore implements RefreshTokenStore {
  readonly records: RefreshTokenRecord[] = [];
  readonly users = new Map<string, SessionIdentity>();

  async transaction<T>(
    work: (transaction: RefreshTokenTransaction) => Promise<T>,
  ): Promise<T> {
    return work({
      findByTokenHashForUpdate: async (hash) =>
        this.records.find((record) => record.tokenHash === hash) ?? null,
      findActiveUser: async (userId) => this.users.get(userId) ?? null,
      markUsed: async (id, at) => {
        const record = this.records.find((item) => item.id === id);
        if (record) record.usedAt = at;
      },
      revokeFamily: async (familyId, at) => {
        for (const record of this.records) {
          if (record.familyId === familyId && !record.revokedAt) {
            record.revokedAt = at;
          }
        }
      },
      insert: async (record) => {
        this.records.push({ id: `record-${this.records.length + 1}`, ...record });
      },
    });
  }
}

function seedRefreshSession(
  store: MemoryRefreshStore,
  token: string,
  expiresAt = new Date(now.getTime() + 60_000),
): void {
  store.users.set(identity.id, identity);
  store.records.push({
    id: "record-1",
    familyId: "family-1",
    userId: identity.id,
    tokenHash: hashRefreshToken(token),
    expiresAt,
    usedAt: null,
    revokedAt: null,
  });
}

test("scrypt password hashes use distinct salts and verify only the right password", async () => {
  const first = await hashPassword("correct horse battery staple");
  const second = await hashPassword("correct horse battery staple");

  assert.notEqual(first, second);
  assert.equal(await verifyPassword("correct horse battery staple", first), true);
  assert.equal(await verifyPassword("wrong password", first), false);
  assert.equal(await verifyPassword("password", "malformed"), false);
});

test("access JWTs carry the session identity and enforce signature and expiry", () => {
  const token = createAccessToken(identity, "family-1", {
    now,
    expiresInSeconds: 60,
  });

  assert.equal(verifyAccessToken(token, now)?.sessionId, "family-1");
  assert.equal(
    verifyAccessToken(token, new Date(now.getTime() + 61_000)),
    null,
  );
  assert.equal(verifyAccessToken(`${token.slice(0, -1)}x`, now), null);
});

test("refresh tokens rotate once and replay revokes their session family", async () => {
  const store = new MemoryRefreshStore();
  const original = generateRefreshToken();
  seedRefreshSession(store, original);

  const rotated = await rotateRefreshToken(store, original, now);
  assert.ok(rotated);
  assert.notEqual(rotated.refreshToken, original);
  assert.equal(store.records[0].usedAt?.getTime(), now.getTime());
  assert.equal(
    store.records.some(
      (record) => record.tokenHash === hashRefreshToken(rotated.refreshToken),
    ),
    true,
  );

  assert.equal(await rotateRefreshToken(store, original, now), null);
  assert.equal(store.records.every((record) => record.revokedAt !== null), true);
});

test("expired refresh tokens are rejected and revoke the session family", async () => {
  const store = new MemoryRefreshStore();
  const expiredToken = generateRefreshToken();
  seedRefreshSession(store, expiredToken, new Date(now.getTime() - 1));

  assert.equal(await rotateRefreshToken(store, expiredToken, now), null);
  assert.equal(store.records[0].revokedAt?.getTime(), now.getTime());
});

test("logout revokes every refresh token in the session family", async () => {
  const store = new MemoryRefreshStore();
  const refreshToken = generateRefreshToken();
  seedRefreshSession(store, refreshToken);
  store.records.push({
    ...store.records[0],
    id: "record-2",
    tokenHash: hashRefreshToken(generateRefreshToken()),
    usedAt: now,
  });

  await revokeRefreshTokenFamily(store, refreshToken, now);
  assert.equal(store.records.every((record) => record.revokedAt !== null), true);
});

test("invitations must have a matching token and be unused, unrevoked, and unexpired", () => {
  const token = generateRefreshToken();
  const invitation = {
    email: "viewer@example.test",
    tokenHash: hashRefreshToken(token),
    expiresAt: new Date(now.getTime() + 1_000),
    acceptedAt: null,
    revokedAt: null,
  };

  assert.equal(isInvitationValid(invitation, token, now), true);
  assert.equal(isInvitationValid(invitation, generateRefreshToken(), now), false);
  assert.equal(
    isInvitationValid(
      { ...invitation, expiresAt: new Date(now.getTime()) },
      token,
      now,
    ),
    false,
  );
  assert.equal(
    isInvitationValid({ ...invitation, acceptedAt: now }, token, now),
    false,
  );
  assert.equal(
    isInvitationValid({ ...invitation, revokedAt: now }, token, now),
    false,
  );
});

test("login lockout is temporary and resets its failure counter after expiry", () => {
  let state = { failedLoginAttempts: 0, lockoutUntil: null as Date | null };
  for (let attempt = 0; attempt < 4; attempt += 1) {
    state = nextFailedLoginState(
      state.failedLoginAttempts,
      state.lockoutUntil,
      now,
    );
    assert.equal(state.lockoutUntil, null);
  }

  state = nextFailedLoginState(
    state.failedLoginAttempts,
    state.lockoutUntil,
    now,
  );
  assert.equal(isTemporarilyLocked(state.lockoutUntil, now), true);

  const afterExpiry = nextFailedLoginState(
    state.failedLoginAttempts,
    state.lockoutUntil,
    new Date(state.lockoutUntil!.getTime() + 1),
  );
  assert.equal(afterExpiry.failedLoginAttempts, 1);
});

test("login rate limiter blocks excess requests until the fixed window expires", () => {
  const limiter = new FixedWindowRateLimiter(2, 1_000);
  assert.equal(limiter.consume("127.0.0.1", 0), null);
  assert.equal(limiter.consume("127.0.0.1", 1), null);
  assert.equal(limiter.consume("127.0.0.1", 2), 998);
  assert.equal(limiter.consume("127.0.0.1", 1_000), null);
});

test("origin policy accepts same-host or configured origins only", () => {
  const allowed = new Set(["https://app.example.test"]);
  assert.equal(
    isTrustedOrigin("http://localhost:5000", "localhost:5000", allowed),
    true,
  );
  assert.equal(
    isTrustedOrigin("https://app.example.test", "api.example.test", allowed),
    true,
  );
  assert.equal(
    isTrustedOrigin("https://attacker.example", "api.example.test", allowed),
    false,
  );
  assert.equal(isTrustedOrigin(undefined, "api.example.test", allowed), false);
});

test("RBAC rejects unauthenticated and insufficiently privileged requests", () => {
  const denied = (user?: typeof identity) => {
    let statusCode = 0;
    let nextCalled = false;
    const req = { user } as never;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    } as never;

    authorize("users:manage")(req, res, (() => {
      nextCalled = true;
    }) as never);
    return { statusCode, nextCalled };
  };

  assert.deepEqual(denied(), { statusCode: 401, nextCalled: false });
  assert.deepEqual(denied({ ...identity, role: "viewer" }), {
    statusCode: 403,
    nextCalled: false,
  });
  assert.deepEqual(denied(identity), { statusCode: 0, nextCalled: true });
});
