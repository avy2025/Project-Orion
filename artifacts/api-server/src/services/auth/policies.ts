export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_MS = 15 * 60 * 1000;

export interface FailedLoginState {
  failedLoginAttempts: number;
  lockoutUntil: Date | null;
}

export function isTemporarilyLocked(
  lockoutUntil: Date | null,
  now: Date,
): boolean {
  return lockoutUntil !== null && lockoutUntil.getTime() > now.getTime();
}

export function nextFailedLoginState(
  failedLoginAttempts: number | null,
  lockoutUntil: Date | null,
  now: Date,
): FailedLoginState {
  const priorAttempts =
    lockoutUntil && lockoutUntil.getTime() <= now.getTime()
      ? 0
      : (failedLoginAttempts ?? 0);
  const attempts = priorAttempts + 1;

  return {
    failedLoginAttempts: attempts,
    lockoutUntil:
      attempts >= MAX_FAILED_LOGIN_ATTEMPTS
        ? new Date(now.getTime() + ACCOUNT_LOCKOUT_MS)
        : null,
  };
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private callsSinceCleanup = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly maxKeys = 10_000,
  ) {
    if (limit < 1 || windowMs < 1 || maxKeys < 1) {
      throw new RangeError("Rate-limit settings must be positive.");
    }
  }

  consume(key: string, now = Date.now()): number | null {
    this.callsSinceCleanup += 1;
    if (this.callsSinceCleanup >= 256 || this.buckets.size >= this.maxKeys) {
      this.prune(now);
    }

    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (!bucket && this.buckets.size >= this.maxKeys) {
        return this.windowMs;
      }
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return null;
    }

    if (bucket.count >= this.limit) {
      return Math.max(1, bucket.resetAt - now);
    }

    bucket.count += 1;
    return null;
  }

  private prune(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
    this.callsSinceCleanup = 0;
  }
}

export function isTrustedOrigin(
  origin: string | undefined,
  host: string | undefined,
  allowedOrigins: ReadonlySet<string>,
): boolean {
  if (!origin || !host) return false;
  if (allowedOrigins.has(origin)) return true;

  try {
    const parsedOrigin = new URL(origin);
    return (
      (parsedOrigin.protocol === "http:" || parsedOrigin.protocol === "https:") &&
      parsedOrigin.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
}
