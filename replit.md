# Project Orion — AI-Native Business Intelligence Operating System

An AI-native SaaS platform designed to augment CRM, email, and calendar workflows with living company intelligence ("Digital Twin"), an evidence-backed Knowledge Repository, interactive Relationship Graph, append-only Timeline, and Human-in-the-Loop AI orchestration.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all workspace packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate React Query API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push Drizzle DB schema to PostgreSQL
- `npx tsx lib/db/src/seed.ts` — seed PostgreSQL with realistic initial enterprise intelligence data
- Required env: `DATABASE_URL` (PostgreSQL connection string), `JWT_SECRET` (optional in dev)

## Technology Stack

- **Monorepo**: pnpm workspaces, Node.js, TypeScript 5.9
- **Backend API**: Express 5 with async route handlers & Pino logging
- **Database ORM**: PostgreSQL + Drizzle ORM (`@workspace/db`)
- **Schema & Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API Specification & Codegen**: OpenAPI 3.1 (`lib/api-spec/openapi.yaml`) + Orval
- **Frontend App**: Vite + React 18 + TailwindCSS + Lucide Icons (`artifacts/figma-design`)

## Repository Map

- `lib/db/src/schema/` — Source of truth for Drizzle database models:
  - `helpers.ts`: UUID PK/FK builders, audit timestamps, soft-delete column, and pgEnums
  - `organizations.ts`: Tenant boundary & AI configuration (`organizations`)
  - `users.ts`: User accounts, RBAC roles, teams, & team memberships (`users`, `teams`, `team_members`)
  - `companies.ts`: Digital Twin company profile with firmographics & health score (`companies`)
  - `contacts.ts`: Key decision makers & influence scores (`contacts`)
  - `evidence.ts`: Source attribution objects with URL & reliability score (`evidence`)
  - `knowledge-facts.ts`: Atomic intelligence items & fact-evidence join (`knowledge_facts`, `fact_evidence`)
  - `relationship-edges.ts`: Interactive Relationship Graph edges (`relationship_edges`)
  - `timeline-events.ts`: Append-only chronological entity events (`timeline_events`)
  - `audit-logs.ts`: Write-once tamper-evident audit history (`audit_logs`)
- `artifacts/api-server/src/` — Express 5 REST API Server:
  - `middlewares/auth.ts`: Bearer JWT auth & dev-bypass header support
  - `middlewares/rbac.ts`: Fail-closed role-based access control with privilege hierarchy
  - `middlewares/error-handler.ts`: Standardized error envelope & typed error classes
  - `routes/`: Express route handlers (`companies.ts`, `contacts.ts`, `knowledge.ts`, `timeline.ts`, `graph.ts`, `audit.ts`)
- `lib/api-spec/openapi.yaml` — OpenAPI 3.1 contract definition
- `lib/db/src/seed.ts` — Seed script for initial database setup

## Key Architecture Decisions

1. **Multi-Tenant Isolation**: Tenant boundary enforced via `org_id` foreign keys on every table and mandatory query filtering at the route layer.
2. **Archive-Not-Delete (SRS §9.6)**: Permanent hard-deletion is forbidden for verified objects; objects use `archived_at` soft-delete timestamps.
3. **Evidence-Backed Knowledge (BR-SW-03)**: Every fact in the Knowledge Repository links to ≥1 Evidence record via `fact_evidence` join table.
4. **Append-Only Event Timeline (FR-OT-01)**: Timeline events are never updated or soft-deleted; corrections append new records referencing `corrects_event_id`.
5. **Tamper-Evident Audit Logging (FR-SEC-03)**: Write-once audit log without `updatedAt` or soft-delete columns. Audit-critical mutations fail if the audit log insertion fails.
6. **Optimistic Locking (SRS §12.7)**: Concurrent modifications to core master data entities use incrementing `version` counters.
