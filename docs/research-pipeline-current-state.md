# Research Pipeline — Current State Map

Investigation snapshot (no code changes). Commit at time of writing: `2d99723`
("refactor(research): route engine web evidence through provider registry").
All paths relative to repo root. Line numbers refer to that commit.

---

## Wikipedia call site

**File:** `artifacts/api-server/src/services/research-agent/web.ts` (231 lines)

- **Only export of substance:** `gatherWebEvidence(companyName: string): Promise<WebEvidenceItem[]>` — web.ts:113.
- **Return shape (`WebEvidenceItem`, web.ts:13–21) is already-normalized fields, NOT raw Wikipedia JSON:**
  - `category` (mapped to internal taxonomy: `expansion`, `technology_adoption`, `hiring`, `annual_revenue`, `leadership_move`)
  - `factLabel` / `factValue` (Founded, Industry, Headquarters, Employees, Revenue, Key People, Overview)
  - `sourceName` (always `"Wikipedia"`), `sourceUrl` (article URL), `snippet`, `reliability` (0–1 float: 0.85/0.8/0.75/0.7 per field)
  - The raw MediaWiki responses (search hits, intro extract, wikitext) are consumed *inside* the function and never escape. The infobox parser (`parseInfobox`, web.ts:74–101) and markup cleaner (`cleanWiki`, web.ts:45–71) operate on internal strings.
- **HTTP calls per lookup: up to 3**, sequentially/parallel:
  1. `action=query&list=search` (web.ts:117–119) → resolves article title
  2. `action=query&prop=extracts&exintro` and 3. `action=parse&prop=wikitext` — fired in parallel via `Promise.all` (web.ts:124–129)
- **Error handling / fallback (never throws):**
  - Empty/whitespace query → returns `[]` (web.ts:114–115)
  - Search miss (no title) → `[]` (web.ts:120–121)
  - Any fetch failure, non-OK status, or timeout → `fetchJson` returns `null` (8 s `AbortController` timeout, web.ts:27–42); downstream code treats null as missing and skips the field/article
  - Missing infobox params → individual fact items are simply omitted
- **Provider wrapper (added by the provider-layer phase, currently in HEAD):**
  - `providers/wikipedia-provider.ts:21` calls `gatherWebEvidence(request.query)` untouched and wraps the result in `ProviderEnvelope`: `{ providerName: "wikipedia", rawResponse: items (verbatim array reference), fetchedAt (ISO now), data: items, confidenceHint (mean item reliability, 0 when empty) }`.
  - `providers/types.ts` defines `ProviderRequest { type: "company"|"person"|"news", query }`, generic `ProviderEnvelope<T>`, `Provider<T>`.
  - `providers/provider-registry.ts` holds one entry (`wikipedia`) and exposes `routeProviderRequest(request)` (provider-registry.ts:24).

## Evidence gathering flow

Exact call chain, Phase 1 entry → storage:

1. **HTTP entry:** `POST /api/research/sessions` — `routes/research.ts:43–77` (`authorize("research:initiate")`, Zod body incl. optional `companyId`/`companyName`). Sole caller of `createAndRun`.
2. **Session creation:** `createAndRun` — `services/research-agent/index.ts:46–87`. Inserts `research_sessions` row (`status: "queued"`); normalizes empty `companyId` to `null` (index.ts:54); stores `companyName` (index.ts:55). Fire-and-forget background run (index.ts:78).
3. **Background runner:** `runOrchestrated` — index.ts:400–428. Sets `status:"running"`; calls `orchestrateResearch({ ..., companyId: session.companyId, companyName: session.companyName, ... })` (index.ts:417–427).
4. **Multi-agent orchestration:** `orchestrateResearch` — `services/agents/orchestrator.ts:62–183`. Enqueues AgentTask + runtime state, then calls `runEngine(...)` (orchestrator.ts:92–120). Its `onStatus` persists agents/events/progress to `research_sessions` on every tick. When the engine returns, final findings/evidence/sources/facts/confidence/contradictions/summary are written back onto the session row as JSON columns (orchestrator.ts:145–163), then explainability payloads, Documentation Agent, Personal Assistant run.
5. **Engine Phase 1 (Web Intelligence)** — `services/research-agent/engine.ts` inside `runEngine` (engine.ts:236–556):
   - Seeded path: `collectEvidence` (engine.ts:79–181) builds an `EvidenceSeed[]` pool from DB only — company row, approved `knowledge_facts`, `fact_evidence`, `evidence` tables; `collectTimeline` (engine.ts:184–197) adds up to 20 timeline events. Non-seeded path: all four start empty (engine.ts:291–296).
   - Target-name resolution, unchanged semantics (engine.ts:304–305):
     `queryFallback = input.query?.trim().length <= 80 ? query : null`; `targetName = context?.name ?? companyName ?? queryFallback`.
   - **The Wikipedia call:** engine.ts:307 —
     `const { data: webItems } = await routeProviderRequest({ type: "company", query: targetName });`
     → registry → `wikipediaProvider.fetch` → `gatherWebEvidence(targetName)`.
   - **Immediate handling of return value (engine.ts:308–340):** if non-empty, items are transformed into `EvidenceSeed[]` (ids `web-${investigationId.slice(0,8)}-${i}`, `sourceType:"web_scrape"`, `sourceDate = now ISO`, `reliability = factConfidence = w.reliability × 100`), then **prepended**: `pool = [...webSeeds, ...pool]` (engine.ts:323). If no `context` exists, a synthetic `CompanyContext` is built from the Overview item (engine.ts:324–334). A session event is pushed (engine.ts:335–339).
     ⚠️ The envelope's `rawResponse`, `fetchedAt`, and `confidenceHint` are destructured away at engine.ts:307 and never consumed today.
   - **Other sources in Phase 1:** Knowledge Repository rows and Timeline events (both DB-derived, gathered in the same phase). Externally, Wikipedia is the *only* live source. Optional LLM enrichment later in the run (engine.ts:485–507, via `callLlmResearch`) contributes ephemeral evidence views + summary only — nothing persisted to the relational evidence table.
6. **Downstream consumption / storage of seeds:**
   - Phase 2 (Data Synthesis, engine.ts:372–431): each plan thread filters the pool by category; per matched seed it checks contradictions (`findConflictingFact`, engine.ts:564–589), builds a finding (`buildFinding`, engine.ts:666–689) and persists it.
   - `persistFinding` (engine.ts:617–664) writes the durable pair: one `evidence` row (sourceType/sourceUrl/sourceName/sourceDate/content=reliabilityScore/collectedBy:"research_agent"/investigationId), one `knowledge_facts` row (`reviewState:"discovered"`, `confidenceScore = reliability/100`, `subjectId = companyId ?? investigationId` — note free-text companies attach facts to the *session id* as pseudo-subject), linked via `fact_evidence`.
   - Everything also lands denormalized as JSON on `research_sessions` (via orchestrator.ts:145–163), which is what the UI renders.

## Evidence/KnowledgeFact schema gaps

Tables: `lib/db/src/schema/evidence.ts:29–63` (`evidence`), `lib/db/src/schema/knowledge-facts.ts:39–106` (`knowledge_facts` + `fact_evidence` join).

**`evidence` columns today:** `id`, `orgId`, `sourceType` (pg enum `evidence_source_type`: `web_scrape | api_provider | crm_sync | user_input | ai_research | email_interaction | calendar_event | document_upload | public_filing` — helpers.ts:165–175), `sourceUrl`, `sourceName`, `sourceDate` (timestamptz), `content` (text excerpt), `contentHash` (varchar, currently never populated by the pipeline), `reliabilityScore` (real), `verificationStatus`, `collectedBy` (varchar, set to `"research_agent"`), `investigationId`, `createdAt/updatedAt/archivedAt`.

Gap flags vs. what a multi-provider pipeline needs:

| Requirement | Status |
|---|---|
| Provider/source name | **Partial.** Only free-text `evidence.sourceName` ("Wikipedia"). No dedicated provider identity column, no provider enum/FK. `collectedBy` carries the agent name, not the data provider. |
| Fetched-at timestamp | **Partial.** No explicit fetched-at column. Row `createdAt` exists; `sourceDate` semantically means "date of the source", though the engine currently stuffs fetch-time into it for web seeds (engine.ts:319, persisted at engine.ts:632). |
| Confidence score | **Exists.** `evidence.reliabilityScore` (real 0–1) and `knowledge_facts.confidenceScore` (real). |
| Raw response payload (untouched) | **Missing.** Only `content` (a snippet/excerpt) exists anywhere. Nothing stores the verbatim provider payload; the envelope's `rawResponse` is discarded at engine.ts:307 before persistence. |

Also relevant: `knowledge_facts.structuredValue` exists but the pipeline never populates it; `fact_evidence` is a plain many-to-many (id, factId, evidenceId, timestamps).

## Provider selection today

**Partial — seam exists, no selection logic.**

- `providers/provider-registry.ts` registers exactly one provider (`wikipedia`). `routeProviderRequest` does not branch on `request.type`, has no capability matching, no fan-out, no fallback ordering — it unconditionally delegates to `WikipediaProvider` (provider-registry.ts:20–27).
- `request.type` ("company"/"person"/"news") is carried but unused; the engine always sends `"company"`.
- A separate, unrelated multi-provider switch exists for LLM enrichment in `services/research-agent/llm.ts` (`getLlmProvider`/`apiKeyFor`, llm.ts:44–64; `callAnthropic`/`callGemini`/`callOpenAiCompatible`). It is outside the provider registry and its output is not persisted as Evidence rows.

## Secrets convention

- **No central config module.** Each service reads `process.env.*` directly — either as module-level constants or inside small accessor functions. Naming is SCREAMING_SNAKE_CASE. No `.env*` files are committed.
- Precedents to match:
  - **LLM keys** — `llm.ts:44–64`: `LLM_PROVIDER` (explicit override), auto-detect by presence of `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` (or `GOOGLE_API_KEY`); generic `LLM_API_KEY` overrides all; plus `LLM_BASE_URL`, `LLM_MODEL`. Pattern: accessor function returns key-or-null, caller degrades gracefully when absent (llm.ts:77–94).
  - **OAuth integrations** — `services/integrations/connections.ts:24–27`: `HUBSPOT_CLIENT_ID`, `HUBSPOT_CLIENT_SECRET`, `HUBSPOT_REDIRECT_URI` as module consts.
  - Others: `DATABASE_URL` guard (lib/db/src/index.ts:7), `JWT_SECRET` (middlewares/auth.ts:41), `PORT`, `LOG_LEVEL`, `NODE_ENV`.
- A first keyed data provider would therefore follow the established pattern: e.g. `process.env.APOLLO_API_KEY` read inside its own provider module (module const or accessor returning null when unset), with graceful degradation identical to `gatherWebEvidence`'s fail-silent behavior.

## Other callers of the research engine

Entry points into `createAndRun` → `orchestrateResearch` → `runEngine`:

- **API route (only server-side trigger):** `POST /api/research/sessions` in `routes/research.ts:43–77`. Read/approve/reject endpoints (`GET /research/sessions`, `GET /research/sessions/:id`, approve/reject finding) consume results but do not invoke the engine.
- **Frontend (only UI caller):** `artifacts/figma-design/client/src/pages/ResearchCenter.tsx` — creates sessions via `POST /api/research/sessions` (ResearchCenter.tsx:281, with the shipped free-text company input submitting `companyId:""` + `companyName`), polls `GET /research/sessions/:id` while queued/running (1500 ms, ResearchCenter.tsx:261–268), and drives approve/reject (:298,:309). Grep confirms no other client file touches `/research/sessions`.
- **Scheduled jobs:** the only scheduler is `services/integrations/scheduler.ts` (30 s `setInterval`) and it syncs CRM `integration_connections` exclusively (`runSync` from the integrations engine — a different engine). It never touches the research pipeline.
- No cron jobs, queue workers, or other services call `createAndRun`/`orchestrateResearch`/`runEngine` (verified by grep across the repo).

Implication: any provider-layer refactor has exactly one live write-path (the POST endpoint) and one UI consumer to keep working; approval/rejection flows depend on persisted `knowledge_facts.factId`s returned by `persistFinding` and must remain stable.
