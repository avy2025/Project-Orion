import crypto, { scrypt as scryptCallback } from "node:crypto";

const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SALT_LENGTH = 16;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const isDevelopment = process.env.NODE_ENV === "development";
const configuredJwtSecret = process.env.JWT_SECRET;
if (
  !isDevelopment &&
  (!configuredJwtSecret || Buffer.byteLength(configuredJwtSecret) < 32)
) {
  throw new Error(
    "JWT_SECRET must be configured with at least 32 bytes outside development.",
  );
}
const JWT_SECRET = configuredJwtSecret || "orion-dev-secret-change-me";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface TokenUser {
  id: string;
  orgId: string;
  email: string;
  displayName: string;
  role: string;
  sessionId?: string;
}

export interface AccessTokenOptions {
  now?: Date;
  expiresInSeconds?: number;
}

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      PASSWORD_KEY_LENGTH,
      SCRYPT_OPTIONS,
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (Buffer.byteLength(password, "utf8") > 1024) {
    throw new Error("Password exceeds the maximum supported length.");
  }

  const salt = crypto.randomBytes(PASSWORD_SALT_LENGTH);
  const key = await deriveKey(password, salt);
  return [
    "scrypt",
    SCRYPT_OPTIONS.N,
    SCRYPT_OPTIONS.r,
    SCRYPT_OPTIONS.p,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

export async function verifyPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  if (Buffer.byteLength(password, "utf8") > 1024) return false;

  const parts = encodedHash.split("$");
  if (
    parts.length !== 6 ||
    parts[0] !== "scrypt" ||
    parts[1] !== String(SCRYPT_OPTIONS.N) ||
    parts[2] !== String(SCRYPT_OPTIONS.r) ||
    parts[3] !== String(SCRYPT_OPTIONS.p) ||
    !/^[A-Za-z0-9_-]+$/.test(parts[4]) ||
    !/^[A-Za-z0-9_-]+$/.test(parts[5])
  ) {
    return false;
  }

  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  if (
    salt.length !== PASSWORD_SALT_LENGTH ||
    expected.length !== PASSWORD_KEY_LENGTH
  ) {
    return false;
  }

  const actual = await deriveKey(password, salt);
  return crypto.timingSafeEqual(actual, expected);
}

export function createAccessToken(
  user: TokenUser,
  sessionId?: string,
  options: AccessTokenOptions = {},
): string {
  const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  const expiresInSeconds =
    options.expiresInSeconds ?? ACCESS_TOKEN_TTL_SECONDS;
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new RangeError("Access-token lifetime must be a positive integer.");
  }

  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      org_id: user.orgId,
      email: user.email,
      name: user.displayName,
      role: user.role,
      ...(sessionId ? { sid: sessionId } : {}),
      iat: nowSeconds,
      exp: nowSeconds + expiresInSeconds,
    }),
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return `${header}.${payload}.${signature}`;
}

export function verifyAccessToken(
  token: string,
  now = new Date(),
): TokenUser | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const header = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    );
    if (
      !header ||
      typeof header !== "object" ||
      Array.isArray(header) ||
      header.alg !== "HS256"
    ) {
      return null;
    }

    const expectedSignature = crypto
      .createHmac("sha256", JWT_SECRET)
      .update(`${parts[0]}.${parts[1]}`)
      .digest();
    const suppliedSignature = Buffer.from(parts[2], "base64url");
    if (
      suppliedSignature.length !== expectedSignature.length ||
      !crypto.timingSafeEqual(suppliedSignature, expectedSignature)
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    );
    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload.org_id !== "string" ||
      payload.org_id.length === 0 ||
      typeof payload.email !== "string" ||
      payload.email.length === 0 ||
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      (payload.sid !== undefined &&
        (typeof payload.sid !== "string" || payload.sid.length === 0)) ||
      (payload.nbf !== undefined &&
        (typeof payload.nbf !== "number" || !Number.isFinite(payload.nbf))) ||
      (payload.name !== undefined && typeof payload.name !== "string") ||
      (payload.role !== undefined && typeof payload.role !== "string")
    ) {
      return null;
    }

    const nowSeconds = now.getTime() / 1000;
    if (
      nowSeconds >= payload.exp ||
      (payload.nbf !== undefined && nowSeconds < payload.nbf)
    ) {
      return null;
    }

    return {
      id: payload.sub,
      orgId: payload.org_id,
      email: payload.email,
      displayName: payload.name || payload.email,
      role: payload.role || "viewer",
      ...(payload.sid ? { sessionId: payload.sid } : {}),
    };
  } catch {
    return null;
  }
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeOrgSlug(slug: string): string {
  return slug.trim().toLowerCase();
}
