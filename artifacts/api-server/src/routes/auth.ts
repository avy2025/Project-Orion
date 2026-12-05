import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { authorize } from "../middlewares/rbac";
import { authenticate } from "../middlewares/auth";
import { isAllowedRequestOrigin } from "../services/auth/origin";
import { FixedWindowRateLimiter } from "../services/auth/policies";
import {
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  login,
  logout,
  refreshSession,
  registerOrganizationOwner,
} from "../services/auth/service";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  normalizeEmail,
} from "../services/auth/tokens";

const router = Router();
const REFRESH_COOKIE = "orion_refresh";
const REFRESH_COOKIE_PATH = "/api/auth";
const loginLimiter = new FixedWindowRateLimiter(30, 15 * 60 * 1000);
const registrationLimiter = new FixedWindowRateLimiter(5, 60 * 60 * 1000);
const inviteAcceptanceLimiter = new FixedWindowRateLimiter(20, 15 * 60 * 1000);

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

const emailSchema = z
  .string()
  .trim()
  .email()
  .max(320)
  .transform(normalizeEmail);
const passwordSchema = z
  .string()
  .min(12)
  .max(1024)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 1024);
const displayNameSchema = z.string().trim().min(1).max(200);
const registrationSchema = z.object({
  organizationName: z.string().trim().min(1).max(240),
  organizationSlug: z
    .string()
    .trim()
    .min(2)
    .max(128)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i)
    .transform((value) => value.toLowerCase()),
  email: emailSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
});
const loginSchema = z.object({
  organizationSlug: z.string().trim().min(1).max(128),
  email: emailSchema,
  password: z.string().min(1).max(1024),
});
const invitationSchema = z.object({ email: emailSchema });
const invitationAcceptanceSchema = z.object({
  token: z.string().min(40).max(128),
  displayName: displayNameSchema,
  password: passwordSchema,
});

function requireTrustedOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!isAllowedRequestOrigin(req.get("origin"), req.get("host"))) {
    res.status(403).json({
      error: {
        code: "ORIGIN_NOT_ALLOWED",
        message: "Request origin is not allowed.",
      },
    });
    return;
  }
  next();
}

function applyRateLimit(
  limiter: FixedWindowRateLimiter,
  req: Request,
  res: Response,
): boolean {
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const retryAfterMs = limiter.consume(key);
  if (retryAfterMs === null) return true;

  res.setHeader("Retry-After", String(Math.ceil(retryAfterMs / 1000)));
  res.status(429).json({
    error: {
      code: "RATE_LIMITED",
      message: "Too many authentication attempts. Try again later.",
    },
  });
  return false;
}

function setRefreshCookie(
  res: Response,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
    expires: expiresAt,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: REFRESH_COOKIE_PATH,
  });
}

function sendCredentials(
  res: Response,
  statusCode: number,
  credentials: Awaited<ReturnType<typeof login>>,
): void {
  setRefreshCookie(res, credentials.refreshToken, credentials.refreshExpiresAt);
  res.status(statusCode).json({
    data: {
      user: credentials.user,
      accessToken: credentials.accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshExpiresAt: credentials.refreshExpiresAt.toISOString(),
    },
  });
}

router.post(
  "/auth/register",
  requireTrustedOrigin,
  (req, res, next) => {
    if (applyRateLimit(registrationLimiter, req, res)) next();
  },
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = registrationSchema.parse(req.body);
      sendCredentials(res, 201, await registerOrganizationOwner(input));
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/auth/login",
  requireTrustedOrigin,
  (req, res, next) => {
    if (applyRateLimit(loginLimiter, req, res)) next();
  },
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const credentials = await login(loginSchema.parse(req.body));
      sendCredentials(res, 200, credentials);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/auth/refresh",
  requireTrustedOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const credentials = await refreshSession(
        req.cookies?.[REFRESH_COOKIE],
      );
      sendCredentials(res, 200, credentials);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/auth/logout",
  requireTrustedOrigin,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await logout(req.cookies?.[REFRESH_COOKIE]);
      clearRefreshCookie(res);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/auth/invitations",
  requireTrustedOrigin,
  authenticate,
  authorize("users:manage"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email } = invitationSchema.parse(req.body);
      const invitation = await createOrganizationInvitation(
        req.user!.orgId,
        req.user!.id,
        email,
      );
      res.status(201).json({
        data: {
          id: invitation.id,
          email: invitation.email,
          token: invitation.token,
          expiresAt: invitation.expiresAt.toISOString(),
          role: "viewer",
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/auth/invitations/accept",
  requireTrustedOrigin,
  (req, res, next) => {
    if (applyRateLimit(inviteAcceptanceLimiter, req, res)) next();
  },
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const credentials = await acceptOrganizationInvitation(
        invitationAcceptanceSchema.parse(req.body),
      );
      sendCredentials(res, 201, credentials);
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/auth/me",
  authenticate,
  (req: Request, res: Response) => {
    const { id, orgId, email, displayName, role } = req.user!;
    res.json({ data: { id, orgId, email, displayName, role } });
  },
);

export default router;
