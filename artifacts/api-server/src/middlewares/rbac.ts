/**
 * Role-Based Access Control Middleware (SRS §14.2–14.3, FR-SEC-02)
 *
 * Enforces granular, role-based permissions consistently across every module.
 * Fail-closed: if the permission check faults, the request is denied (SRS §14.2).
 *
 * Roles follow a hierarchical model:
 *   owner > admin > sales_manager > [sdr, bdr, ae, research_analyst, ...] > viewer
 *
 * This middleware is applied AFTER the authenticate middleware.
 */

import type { Request, Response, NextFunction } from "express";
import { logger } from "../lib/logger";

// ─── Role Hierarchy ─────────────────────────────────────────────────────────

/**
 * Numeric privilege level for each role.
 * Higher number = more privileges.
 * Roles at the same level have equal privilege (peer roles).
 */
const ROLE_LEVELS: Record<string, number> = {
  owner: 100,
  admin: 90,
  sales_manager: 70,
  marketing_manager: 70,
  revops: 70,
  csm: 60,
  ae: 50,
  sdr: 50,
  bdr: 50,
  research_analyst: 50,
  compliance_officer: 60,
  viewer: 10,
};

// ─── Permission Definitions ─────────────────────────────────────────────────

/**
 * Permissions are defined as resource:action pairs.
 * Each permission maps to a minimum role level required.
 */
export const PERMISSIONS = {
  // Organization management
  "org:manage": 90, // admin+
  "org:view": 10, // any authenticated

  // User management (FR-ADM-01)
  "users:manage": 90, // admin+
  "users:view": 70, // managers+

  // Team management (FR-ADM-02)
  "teams:manage": 90, // admin+
  "teams:view": 10, // any authenticated

  // AI configuration (FR-ADM-03)
  "ai:configure": 90, // admin+

  // Multi-Agent Orchestration (FR-ORC-01, FR-ORC-03)
  "agents:view": 10,
  "agents:manage": 90,

  // Explainability (FR-XAI-01)
  "explainability:view": 10,

  // Companies (FR-CI-01)
  "companies:create": 50,
  "companies:read": 10,
  "companies:update": 50,
  "companies:archive": 70,

  // Contacts
  "contacts:create": 50,
  "contacts:read": 10,
  "contacts:update": 50,
  "contacts:archive": 70,

  // Research (FR-RC-01)
  "research:initiate": 50,
  "research:view": 10,

  // Knowledge (FR-KR-03)
  "knowledge:create": 50,
  "knowledge:approve": 70,
  "knowledge:view": 10,

  // Outreach (FR-OUT-01, FR-OUT-02)
  "outreach:create": 50,
  "outreach:approve": 70,
  "outreach:view": 10,

  // CRM Integration (FR-CRM-01)
  "integrations:manage": 90,
  "integrations:view": 70,

  // Content Library / Repository (PRD §10.9)
  "documents:view": 10,
  "documents:create": 50,
  "documents:update": 50,
  "documents:archive": 70,

  // Outreach opt-out (UC-02 F2) — consent management is elevated
  "outreach:opt_out": 50,

  // Analytics (FR-ANA-01)
  "analytics:view_own": 10,
  "analytics:view_team": 70,
  "analytics:view_org": 90,

  // In-app notifications (FR-NOT-01, FR-NOT-02)
  "notifications:view": 10,
  "notifications:update": 10,

  // Audit logs (FR-SEC-03)
  "audit:view": 60, // compliance + admin

  // Timeline
  "timeline:view": 10,
  "timeline:create": 50,

  // Relationship Graph
  "graph:view": 10,
  "graph:edit": 50,
} as const;

export type Permission = keyof typeof PERMISSIONS;

// ─── Middleware Factory ─────────────────────────────────────────────────────

/**
 * Creates a middleware that checks if the authenticated user has the required permission.
 *
 * Usage:
 *   router.post("/companies", authorize("companies:create"), handler);
 *   router.get("/audit", authorize("audit:view"), handler);
 */
export function authorize(...requiredPermissions: Permission[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = req.user;

      // Fail-closed: no user means no access
      if (!user) {
        res.status(401).json({
          error: {
            code: "UNAUTHENTICATED",
            message: "Authentication required",
          },
        });
        return;
      }

      const userLevel = ROLE_LEVELS[user.role] ?? 0;

      for (const perm of requiredPermissions) {
        const requiredLevel = PERMISSIONS[perm];

        if (userLevel < requiredLevel) {
          logger.warn(
            {
              userId: user.id,
              role: user.role,
              permission: perm,
              userLevel,
              requiredLevel,
            },
            "RBAC: permission denied",
          );

          res.status(403).json({
            error: {
              code: "PERMISSION_DENIED",
              message: `Insufficient permissions. Required: ${perm}`,
            },
          });
          return;
        }
      }

      next();
    } catch (err) {
      // Fail-closed on fault (SRS §14.2)
      logger.error({ err }, "RBAC: permission check fault — fail-closed");
      res.status(403).json({
        error: {
          code: "PERMISSION_DENIED",
          message: "Permission check failed. Access denied by default.",
        },
      });
    }
  };
}

/**
 * Convenience: require the user to be at least an admin.
 */
export const requireAdmin = authorize("org:manage");

/**
 * Convenience: require the user to be at least a manager-level role.
 */
export const requireManager = authorize("users:view");
