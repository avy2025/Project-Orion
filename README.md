# Project Orion — AI-Native Business Intelligence Operating System

Project Orion is an AI-native SaaS platform that augments CRM, email, and calendar workflows with **living company intelligence**. It maintains a "Digital Twin" of each customer — a computed health score, decision-maker map, funding/hiring signals, and an evidence-backed knowledge base — orchestrated through a human-in-the-loop approval workflow.

## Features

- **Company Intelligence (Digital Twin)** — `GET /companies/:id/profile` aggregates firmographics, a computed health score (growth, hiring, funding, tech adoption, leadership stability), decision makers, funding history, open roles, buying signals, news, and an AI summary.
- **Knowledge Repository** — atomic facts backed by ≥1 evidence record each, with a `discovered → validated → approved` / `archived` approval workflow (approve/reject endpoints, audit-logged).
- **Relationship Graph** — interactive relationship edges between companies and contacts.
- **Append-only Timeline** — chronological event history; records are never updated or deleted (corrections append new records).
- **Multi-tenant & audited** — `org_id` isolation on every table, RBAC with privilege hierarchy, tamper-evident audit log, optimistic locking on master data.

## Tech Stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces · Node.js · TypeScript 5.9 |
| Backend | Express 5 · Pino logging · Zod (`zod/v4`) |
| Database | PostgreSQL · Drizzle ORM (`@workspace/db`) |
| API Contract | OpenAPI 3.1 (`lib/api-spec/openapi.yaml`) |
| Frontend | Vite · React · TailwindCSS · Lucide · React Query (`artifacts/figma-design`) |

## Repository Map

```
lib/db/src/schema/        Drizzle data models (source of truth)
  helpers.ts              UUID PK/FK builders, audit timestamps, soft-delete, pgEnums
  organizations.ts        Tenant boundary & AI configuration
  users.ts                Users, RBAC roles, teams
  companies.ts            Digital Twin profile + health score
  contacts.ts             Decision makers & influence scores
  evidence.ts             Source attribution (URL + reliability)
  knowledge-facts.ts      Atomic facts + fact-evidence join
  relationship-edges.ts   Graph edges
  timeline-events.ts      Append-only events
  audit-logs.ts           Write-once audit history
lib/db/src/seed.ts        Seed script with realistic enterprise data
lib/api-spec/openapi.yaml OpenAPI 3.1 contract
artifacts/api-server/     Express 5 REST API server (port 5000)
artifacts/figma-design/   Vite + React frontend (port 5173)
scripts/                  Workspace utility scripts
```

## Prerequisites

- **Node.js** ≥ 22
- **pnpm** 11.20.0 (`corepack enable` if not already available)
- **PostgreSQL** running locally (e.g. `brew services start postgresql` / PostgreSQL Windows service)

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure the database

Project Orion expects a PostgreSQL connection string in `DATABASE_URL` and an `orion` database. Example (PowerShell):

```powershell
$env:DATABASE_URL = "postgres://postgres:your-password@127.0.0.1:5432/orion"
```

Create the database if it doesn't exist:

```bash
createdb orion
```

Push the schema and seed realistic data:

```bash
pnpm --filter @workspace/db run push
npx tsx lib/db/src/seed.ts
```

### 3. Run the API server (port 5000)

The api-server requires `DATABASE_URL`, `PORT`, and `NODE_ENV`. `NODE_ENV=development` enables dev-bypass headers so the UI can call protected routes without a real login token.

```powershell
$env:PORT = "5000"
$env:NODE_ENV = "development"
$env:DATABASE_URL = "postgres://postgres:your-password@127.0.0.1:5432/orion"

pnpm --filter @workspace/api-server run build
pnpm --filter @workspace/api-server run start
```

> The `dev` script in `artifacts/api-server/package.json` uses POSIX `export`, so on Windows set the env vars in PowerShell first (as above) and run `build` + `start` directly.

### 4. Run the frontend (port 5173)

In a second terminal:

```powershell
pnpm --filter @workspace/figma-design run dev
```

Open **http://localhost:5173/intelligence** — the vite dev proxy forwards `/api` to `http://localhost:5000` and injects `x-dev-user-id: admin-user-id`, `x-dev-org-id: acme-org-id`, `x-dev-role: admin` headers in development (see `artifacts/figma-design/vite.config.ts`).

### 5. One-command local dev (optional, Windows)

Run the API server and the frontend together from a single command. A launcher builds the API server and opens **two terminal windows** — one for the API (port 5000) and one for Vite (port 5173) — and prints the URLs.

```powershell
.\dev.ps1            # or double-click dev.cmd
.\dev.ps1 -KillExisting   # auto-kill stale processes already on ports 5000/5173
```

Implementation:

| File | Purpose |
|---|---|
| `dev.ps1` | Launcher: port guard, API build, spawns the two terminals |
| `dev.cmd` | Double-clickable wrapper around `dev.ps1` |
| `scripts/dev/api-server.development.ps1` | Builds & starts the API server (`PORT=5000`, `NODE_ENV=development`) |
| `scripts/dev/frontend.development.ps1` | Starts the Vite dev server (port 5173) |

The scripts reuse an existing `DATABASE_URL` from the environment and otherwise default to `postgres://postgres@127.0.0.1:5432/orion`. Runtime server logs are written to `artifacts/*/*.{out,err}.log` and ignored by git.

## Local Request Flow

The diagram below shows how a frontend request to the **Digital Twin profile** flows through the dev proxy (which injects dev-bypass auth headers) to the API server and database.

```mermaid
sequenceDiagram
    autonumber
    participant U as User (Browser)
    participant FE as Frontend (Vite :5173)
    participant V as Vite Dev Proxy
    participant API as API Server (Express :5000)
    participant M as authenticate Middleware
    participant DB as PostgreSQL

    U->>FE: GET /intelligence
    FE-->>U: Render app shell

    U->>FE: Open company Digital Twin
    FE->>V: GET /api/companies/:id/profile
    V->>V: Inject X-Dev-* headers (NODE_ENV=development)
    V->>API: Forward GET /api/companies/:id/profile
    API->>M: authenticate (Bearer JWT or X-Dev-*)
    M-->>API: req.user { id, orgId, role }
    API->>M: authorize("companies:read")
    API->>DB: Query company, health score, decision makers, facts, timeline
    DB-->>API: Aggregated profile data
    API-->>V: 200 { data: profile }
    V-->>FE: 200 { data: profile }
    FE-->>U: Render Digital Twin dashboard
```

## API Overview

All routes under `/api` except `/healthz` require authentication (`authenticate` middleware — Bearer JWT, or `X-Dev-*` headers in dev).

| Method | Path | Description |
|---|---|---|
| GET | `/api/healthz` | Health check (public) |
| GET | `/api/companies` | List companies |
| GET | `/api/companies/:id` | Company detail |
| GET | `/api/companies/:id/profile` | **Digital Twin profile** (health score, decision makers, funding, hiring, signals, AI summary) |
| POST / PATCH / DELETE | `/api/companies[/:id]` | Company CRUD |
| GET / POST | `/api/contacts[/:id]` | Contacts (decision makers) CRUD |
| GET / POST | `/api/knowledge/facts` | List / create facts |
| GET | `/api/knowledge/facts/:id` | Fact detail (with evidence) |
| POST | `/api/knowledge/facts/:id/approve` | Approve fact (validated) |
| POST | `/api/knowledge/facts/:id/reject` | Reject fact (archived) |
| GET / POST | `/api/evidence` | Evidence records |
| GET / POST | `/api/timeline/events` | Append-only timeline |
| GET / POST | `/api/graph/edges` | Relationship graph |
| GET | `/api/audit-logs` | Audit history |

Full contract: `lib/api-spec/openapi.yaml`.

## Useful Commands

```bash
pnpm run typecheck        # Typecheck every workspace package
pnpm run build            # Typecheck + build all packages
pnpm --filter @workspace/api-server run dev   # API server (POSIX shell)
pnpm --filter @workspace/figma-design run dev # Frontend dev server
pnpm --filter @workspace/db run push          # Push Drizzle schema
npx tsx lib/db/src/seed.ts                    # Seed database
```

## Architecture Decisions

1. **Multi-tenant isolation** — every table carries `org_id`; queries filter by it at the route layer (fail-closed).
2. **Archive-not-delete** — permanent hard-deletion is forbidden for verified objects; use `archived_at` soft deletes.
3. **Evidence-backed knowledge** — every fact links to ≥1 evidence record via `fact_evidence`.
4. **Append-only timeline** — events are never mutated or deleted; corrections append `corrects_event_id` references.
5. **Tamper-evident audit log** — write-once, no `updatedAt`/soft-delete columns; audit-critical mutations fail if the audit insert fails.
6. **Optimistic locking** — `version` counters on core master-data entities to guard concurrent edits.
7. **Health score (PRD §10.2)** — weighted composite of growth (25%), hiring (20%), funding (20%), tech adoption (15%), leadership stability (20%), baseline 50, clamped 0–100.

## License

MIT
