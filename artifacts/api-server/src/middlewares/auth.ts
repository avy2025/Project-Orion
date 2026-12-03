/**
 * Authentication Middleware (SRS §14.1, FR-SEC-01)
 *
 * Phase 2 implementation: JWT Bearer token authentication.
 * In development mode, supports a dev-bypass header when explicitly enabled.
 *
 * This middleware:
 * 1. Extracts the Bearer token from the Authorization header
 * 2. Verifies and decodes the JWT
 * 3. Attaches the authenticated user context to req.user
 * 4. Rejects unauthenticated requests (fail-closed per SRS §14.2)
 *
 * Future: Replace with full OIDC/OAuth2 integration (SRS §13.4).
 */

import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { logger } from "../lib/logger";

// ─── Authenticated User Context ─────────────────────────────────────────────

export interface AuthUser {
  id: string;
  orgId: string;
  email: string;
  displayName: string;
  role: string;
}

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// ─── JWT Utilities (simplified for Phase 2 — no external IdP yet) ───────────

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

function isDevAuthBypassEnabled(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_AUTH_BYPASS === "true"
  );
}

/**
 * Verify an HS256 JWT and validate its required identity and time claims.
 */
function decodeToken(token: string): AuthUser | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const header = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf-8"),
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
      Buffer.from(parts[1], "base64url").toString("utf-8"),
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
      !Number.isFinite(payload.exp)
    ) {
      return null;
    }

    const now = Date.now() / 1000;
    if (now >= payload.exp) {
      return null;
    }
    if (
      payload.nbf !== undefined &&
      (typeof payload.nbf !== "number" ||
        !Number.isFinite(payload.nbf) ||
        now < payload.nbf)
    ) {
      return null;
    }
    if (
      (payload.name !== undefined && typeof payload.name !== "string") ||
      (payload.role !== undefined && typeof payload.role !== "string")
    ) {
      return null;
    }

    return {
      id: payload.sub,
      orgId: payload.org_id,
      email: payload.email,
      displayName: payload.name || payload.email,
      role: payload.role || "viewer",
    };
  } catch {
    return null;
  }
}

/**
 * Create a signed JWT token (for login / dev use).
 * In production this would come from the IdP, not be self-issued.
 */
export function createToken(user: AuthUser, expiresInSeconds = 86400): string {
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
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    }),
  ).toString("base64url");

  // Simplified HMAC — use 'jose' or 'jsonwebtoken' in production
  const signature = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return `${header}.${payload}.${signature}`;
}

// ─── Middleware ──────────────────────────────────────────────────────────────

/**
 * Authentication middleware.
 *
 * Extracts and verifies a JWT from the Authorization: Bearer header.
 * In development, accepts X-Dev-User-Id + X-Dev-Org-Id only when the bypass
 * is explicitly enabled.
 */
export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // ── Explicit local development bypass ─────────────────────────────────
  if (isDevAuthBypassEnabled() && req.headers["x-dev-user-id"]) {
    req.user = {
      id: req.headers["x-dev-user-id"] as string,
      orgId: (req.headers["x-dev-org-id"] as string) || "dev-org",
      email: (req.headers["x-dev-email"] as string) || "dev@orion.local",
      displayName:
        (req.headers["x-dev-name"] as string) || "Development User",
      role: (req.headers["x-dev-role"] as string) || "admin",
    };
    return next();
  }

  // ── Extract Bearer token ──────────────────────────────────────────────
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({
      error: {
        code: "UNAUTHENTICATED",
        message: "Missing or invalid Authorization header",
      },
    });
    return;
  }

  const token = authHeader.slice(7);
  const user = decodeToken(token);

  if (!user) {
    logger.warn({ path: req.path }, "Invalid or expired token");
    res.status(401).json({
      error: {
        code: "UNAUTHENTICATED",
        message: "Invalid or expired token",
      },
    });
    return;
  }

  req.user = user;
  next();
}

/**
 * Optional auth — attaches user if token is present, but doesn't reject.
 * Useful for public endpoints that behave differently when authenticated.
 */
export function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    const user = decodeToken(token);
    if (user) req.user = user;
  }

  // Explicit local development bypass
  if (
    isDevAuthBypassEnabled() &&
    req.headers["x-dev-user-id"] &&
    !req.user
  ) {
    req.user = {
      id: req.headers["x-dev-user-id"] as string,
      orgId: (req.headers["x-dev-org-id"] as string) || "dev-org",
      email: (req.headers["x-dev-email"] as string) || "dev@orion.local",
      displayName:
        (req.headers["x-dev-name"] as string) || "Development User",
      role: (req.headers["x-dev-role"] as string) || "admin",
    };
  }

  next();
}
