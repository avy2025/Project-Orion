/**
 * Standardized API Error Handler (SRS §15, §18.7)
 *
 * Maps errors to the structured error-response envelope defined in SRS §15.13.
 * Every API error includes a machine-readable code and a human-readable message.
 */

import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod/v4";
import { logger } from "../lib/logger";

// ─── Error Classes ──────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** 400 — Validation error (SRS §15.1) */
export class ValidationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(400, "VALIDATION_ERROR", message, details);
  }
}

/** 404 — Resource not found */
export class NotFoundError extends ApiError {
  constructor(resource: string, id?: string) {
    super(
      404,
      "NOT_FOUND",
      id ? `${resource} '${id}' not found` : `${resource} not found`,
    );
  }
}

/** 409 — Business rule violation (SRS §15.2) */
export class BusinessRuleError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(409, "BUSINESS_RULE_VIOLATION", message, details);
  }
}

/** 422 — AI processing error (SRS §15.3) */
export class AiError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(422, "AI_PROCESSING_ERROR", message, details);
  }
}

/** 502 — Integration / External service error (SRS §15.4) */
export class IntegrationError extends ApiError {
  constructor(message: string, details?: unknown) {
    super(502, "INTEGRATION_ERROR", message, details);
  }
}

// ─── Error Response Envelope ────────────────────────────────────────────────

interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

// ─── Middleware ──────────────────────────────────────────────────────────────

/**
 * Global error handler.
 * Must be registered LAST in the Express middleware chain.
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Already sent headers — nothing we can do
  if (res.headersSent) {
    return;
  }

  const requestId =
    (req.headers["x-request-id"] as string) || (req as any).id;

  // ── Zod Validation Errors ─────────────────────────────────────────────
  if (err instanceof ZodError) {
    const body: ErrorResponse = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
        requestId,
      },
    };
    res.status(400).json(body);
    return;
  }

  // ── Known API Errors ──────────────────────────────────────────────────
  if (err instanceof ApiError) {
    const body: ErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    };
    res.status(err.statusCode).json(body);
    return;
  }

  // ── Unknown Errors — log and return 500 ───────────────────────────────
  logger.error(
    { err, path: req.path, method: req.method },
    "Unhandled error",
  );

  const body: ErrorResponse = {
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred",
      requestId,
    },
  };
  res.status(500).json(body);
}
