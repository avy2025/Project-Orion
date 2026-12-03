# Project Orion — AI-Native Business Intelligence Operating System

An AI-native SaaS platform that augments CRM, email, and calendar workflows with living company intelligence ("Digital Twin"), an evidence-backed Knowledge Repository, an interactive Relationship Graph, an append-only Timeline, and Human-in-the-Loop AI orchestration (agents, campaigns, research).

## Run & Operate

```sh
pnpm install

# 1. Database
pnpm --filter @workspace/db run push     # push Drizzle schema to PostgreSQL
npx tsx lib/db/src/seed.ts               # seed realistic enterprise demo data

# 2. API server (port 5000)
pnpm --filter @workspace/api-server run dev

# 3. Frontend (port 5173; Vite proxy injects dev auth bypass headers)
pnpm --filter @workspace/figma-design run dev
```

> **Schema convention (IMPORTANT):** This project uses **`drizzle-kit push`** as its *only* schema-application mechanism. There are **no versioned migration files** — no `drizzle/` (or `meta/_journal.json`) migrations directory exists, the config (`lib/db/drizzle.config.ts`) has no `out` folder, and `lib/db/package.json` exposes only `push`/`push-force`, not `generate`/`migrate`. This is the documented, established workflow (see step 1 above; every historical schema change, e.g. the `evidence` provenance columns, was applied via `push` with zero committed migration SQL). A fresh clone provisions its schema by running `pnpm --filter @workspace/db run push` (against an empty `DATABASE_URL`) before seeding. **When adding or changing a table/column, edit the Drizzle schema under `lib/db/src/schema/` and apply with `pnpm --filter @workspace/db run push` — do NOT generate or expect a migration file.**

- Required env: `DATABASE_URL` (PostgreSQL connection string) and `NODE_ENV=development`. `JWT_SECRET` may be unset during local development; outside development it must be configured with at least 32 bytes.
- The API dev script explicitly enables `DEV_AUTH_BYPASS=true`. The Vite dev proxy forwards `/api/*` to `localhost:5000` and injects `x-dev-user-id` / `x-dev-org-id` / `x-dev-role`; those headers are accepted only when both `NODE_ENV=development` and `DEV_AUTH_BYPASS=true`. The seeded dev identity is user `admin-user-id`, org `acme-org-id`.
- Alternative run: `pnpm --filter @workspace/api-server run start` after `run build`, or serve the built frontend from `artifacts/figma-design/dist/public`.

## Local development secrets

API keys are read from `process.env` (see the research providers, llm, and integrations modules). For local development, copy the committed template and fill in your real keys:

```sh
cp .env.example .env    # then edit .env with your real keys
```

The api-server entrypoint loads `.env` via `dotenv` at startup (`artifacts/api-server/src/lib/loadenv.ts`) — no manual shell export needed. dotenv never overrides an already-set variable, so a shell export still wins if you prefer it. `.env` is git-ignored; only `.env.example` (the placeholder template) is committed.

> **Replit deployment is separate.** The deployed Replit app does **not** read your local `.env` — it reads the same keys from **Replit Secrets** (Tools → Secrets), which are injected into `process.env` at deploy time. Local `.env` and Replit Secrets are two separate places, and both need the same keys if you want local dev and the Replit deployment to both work.

## Verify

```sh
pnpm run typecheck                  # full workspace typecheck
pnpm --filter @workspace/api-server run test   # business-rule integration tests (node:test; needs DB up)
pnpm --filter @workspace/figma-design run check # frontend tsc
pnpm --filter @workspace/figma-design run build # frontend production build
pnpm --filter @workspace/api-spec run codegen   # regenerate React Query hooks + Zod from OpenAPI
```

## Technology Stack

- **Monorepo**: pnpm workspaces, Node.js ≥20, TypeScript 5.9
- **Backend API**: Express 5 + Pino logging, `@workspace/api-server`
- **Database ORM**: PostgreSQL + Drizzle ORM (`@workspace/db`)
- **Schema & Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API Contract**: OpenAPI 3.1 (`lib/api-spec/openapi.yaml`) + Orval codegen
- **Frontend App**: Vite + React 18 + TanStack Query + TailwindCSS + shadcn/Radix UI + recharts + wouter (`artifacts/figma-design`)

## Repository Map

- `lib/db/src/schema/` — Drizzle source of truth for every table/enum/type:
  - `helpers.ts`: UUID PK/FK builders, timestamps, soft-delete, lifecycle & status pgEnums
  - `organizations.ts`, `users.ts`: tenant boundary, RBAC roles, teams (`organizations`, `users`, `teams`, `team_members`)
  - `companies.ts`, `contacts.ts`: Digital Twin profiles, decision makers, influence scores
  - `evidence.ts`, `knowledge-facts.ts`: source attribution + facts with `fact_evidence` join
  - `relationship-edges.ts`, `timeline-events.ts`: graph edges and append-only events
  - `research-sessions.ts`, `outreach-messages.ts`, `campaigns.ts`, `campaign-recipients.ts`: research findings + outreach approval workflow
  - `agents.ts`, `agent-tasks.ts`, `notifications.ts`, `audit-logs.ts`, `integrations.ts`, `documents.ts`
- `lib/db/src/seed.ts` — demo seed (companies, contacts, graph, campaigns, agents, research history, knowledge facts, evidence).
- `artifacts/api-server/src/` — Express REST API:
  - `middlewares/auth.ts` (JWT Bearer + dev-bypass), `rbac.ts` (fail-closed role checks), `error-handler.ts` (typed `ApiError` envelope `{ error: { code, message, details? } }`)
  - `routes/`: companies, contacts, knowledge (facts + evidence), timeline, graph, audit-logs, research, campaigns (drafts + approval gate), analytics (dashboard), notifications, integrations (sync/conflicts), documents (repository), agents (fleet + task queue), admin (users/teams/blueprints/audit), explain (XAI payloads)
  - `services/`: company-profile (health score, facts + evidence), research-agent (synthetic findings → Evidence + Fact pairs), campaigns (email/follow-up agents), graph-service, analytics, notifications, audit, admin
  - `test/business-rules.test.mjs` — `node:test` suite spawning the built server; asserts BR-SW-03/02/12/16, FR-KR-03 over HTTP and self-cleans test rows
- `artifacts/figma-design/client/src/` — React frontend:
  - `App.tsx` (routes), `components/layout/{Sidebar,Header}.tsx`
  - `pages/`: `Box` (live dashboard at `/`), CompanyIntelligence, Graph, Timeline, Campaigns, ResearchCenter, Agents, Repository, Integrations, Trust, Analytics, Admin
  - `lib/queryClient.ts`: URL-as-key TanStack Query defaults (`retry: false`, staleTime `Infinity`); fetch throws on non-OK so `isError` is reliable
- `lib/api-spec/openapi.yaml` — OpenAPI 3.1 contract; `lib/api-zod`, `lib/api-client-react`, `lib/api-spec` — generated/consumed packages.

## Key Architecture Decisions

1. **Multi-Tenant Isolation**: `org_id` FK on every table + mandatory org-scoped filtering at the route layer; cross-tenant links rejected (e.g., pre-existing evidence ids are org-verified before linking).
2. **Archive-Not-Delete (SRS §9.6, BR-SW-12)**: Verified objects are archived via `archived_at`, never hard-deleted; AI agents cannot permanently delete verified knowledge (BR-SW-09).
3. **Evidence-Backed Knowledge (BR-SW-03)**: Every fact must be traceable to ≥1 Evidence record. `POST /knowledge/facts` creates the fact and its evidence links in one transaction and rejects the request (409 `BUSINESS_RULE_VIOLATION`) if no evidence is supplied.
4. **Append-Only Timeline (FR-OT-01)**: Timeline events are never updated; corrections append records referencing `corrects_event_id`.
5. **Human-in-the-Loop Outreach (FR-OUT-02, BR-SW-02)**: AI-generated drafts are persisted `pending_approval`; sending requires `outreach:approve` unless an org-level auto-send policy (`full_auto` / `low_risk_auto` ≥80 confidence) explicitly permits it.
6. **Tamper-Evident Audit Logging (FR-SEC-03)**: Write-once audit log; audit-critical mutations fail if the audit write fails.
7. **Optimistic Locking (SRS §12.7)**: Core master-data entities carry incrementing `version` counters.
8. **Frontend state handling**: every page distinguishes loading / error (with Retry) / empty / data states; a failed fetch must never silently render as "empty".

## API Conventions (SRS §18)

- Every response wraps data as `{ data: ... }`; list endpoints return `{ data, pagination: { total, limit, offset, hasMore } }`.
- Errors use `{ error: { code, message } }` with machine-readable codes (`VALIDATION_ERROR`, `BUSINESS_RULE_VIOLATION`, `NOT_FOUND`, `UNAUTHENTICATED`, …) distinct from human-readable messages.
- List endpoints support `limit`/`offset`; high-volume endpoints (knowledge facts, evidence, timeline, companies, contacts, notifications, audit logs, research sessions) support filtering by query params.
