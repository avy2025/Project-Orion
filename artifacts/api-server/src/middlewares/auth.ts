/**
 * Authentication Middleware (SRS §14.1, FR-SEC-01)
 *
 * Verifies signed bearer access tokens and resolves session-backed identities
 * against the current user and organization records.
 */

import type { Request, Response, NextFunction } from "express";
import { logger } from "../lib/logger";
import { validateRefreshSession } from "../services/auth/service";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  createAccessToken,
  verifyAccessToken,
  type TokenUser,
} from "../services/auth/tokens";

export type AuthUser = TokenUser;

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const isDevelopment = process.env.NODE_ENV === "development";

function isDevAuthBypassEnabled(): boolean {
  return (
    isDevelopment &&
    process.env.DEV_AUTH_BYPASS === "true"
  );
}

function setDevUser(req: Request): boolean {
  if (!isDevAuthBypassEnabled() || !req.headers["x-dev-user-id"]) {
    return false;
  }

  req.user = {
    id: req.headers["x-dev-user-id"] as string,
    orgId: (req.headers["x-dev-org-id"] as string) || "dev-org",
    email: (req.headers["x-dev-email"] as string) || "dev@orion.local",
    displayName:
      (req.headers["x-dev-name"] as string) || "Development User",
    role: (req.headers["x-dev-role"] as string) || "admin",
  };
  return true;
}

async function resolveUser(user: TokenUser): Promise<AuthUser | null> {
  if (!user.sessionId) {
    return isDevelopment ? user : null;
  }

  const activeUser = await validateRefreshSession(
    user.sessionId,
    user.id,
    user.orgId,
  );
  return activeUser
    ? { ...activeUser, sessionId: user.sessionId }
    : null;
}

function deny(
  res: Response,
  message = "Invalid or expired token",
): void {
  res.status(401).json({
    error: {
      code: "UNAUTHENTICATED",
      message,
    },
  });
}

/**
 * Compatibility helper for signed test/development tokens.
 * Production requests must use a session-backed token issued by auth service.
 */
export function createToken(
  user: AuthUser,
  expiresInSeconds = ACCESS_TOKEN_TTL_SECONDS,
): string {
  return createAccessToken(
    user,
    user.sessionId,
    { expiresInSeconds },
  );
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader) {
    if (!authHeader.startsWith("Bearer ")) {
      deny(res, "Missing or invalid Authorization header");
      return;
    }

    const user = verifyAccessToken(authHeader.slice(7));
    if (!user) {
      logger.warn({ path: req.path }, "Invalid or expired token");
      deny(res);
      return;
    }

    const resolved = await resolveUser(user);
    if (!resolved) {
      deny(res);
      return;
    }

    req.user = resolved;
    next();
    return;
  }

  if (setDevUser(req)) {
    next();
    return;
  }

  deny(res, "Missing or invalid Authorization header");
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const user = verifyAccessToken(authHeader.slice(7));
    if (user) {
      const resolved = await resolveUser(user);
      if (resolved) req.user = resolved;
    }
  }

  if (!authHeader && !req.user) setDevUser(req);
  next();
}
