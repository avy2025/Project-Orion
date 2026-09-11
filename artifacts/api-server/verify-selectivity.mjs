/**
 * Two-phase live verification of the Gemini synthesis NO-TRIGGER path.
 *
 * Phase D (dry, ZERO Gemini quota):  spawns the API server with both
 *   GEMINI_API_KEY and APOLLO_API_KEY stripped, runs one session against a
 *   company with strong Wikipedia coverage, and asserts the session produces
 *   ZERO contradictions.  With no Gemini key the engine's synthesis block
 *   (engine.ts) is bypassed entirely, so this phase can never spend quota.
 *   Apollo is stripped because the live org pair for this company is a known
 *   contradiction: apollo ("11,000") vs wikipedia ("10,000 (2026)") Employees.
 *
 * Phase P (proof, ONE Gemini-enabled session): spawns the server WITH the
 *   real GEMINI_API_KEY (Apollo still stripped — returning empty makes
 *   apolloReturnedEmpty=true, which is exactly the no-contradiction state), runs
 *   the same session and proves the trigger function GENUINELY declined:
 *     - provider_call_log has ZERO gemini-synthesis rows for the session
 *     - evidence has ZERO gemini-synthesis rows for the session
 *     - the server log shows "[gemini-synthesis] not triggered: <reason>"
 *     - NO 429 / "[gemini-synthesis] API error" appears in the server log
 *       (a quota-blocked attempt must NOT be dressed up as a no-trigger pass)
 *
 * Every proof query is gathered into `proof` and persisted to verify-proof.json
 * BEFORE cleanup(); cleanup is strictly the last DB-touching action (per commit
 * 5b3bf16).  Phase D and P each clean up after their own session.
 *
 * Run:  node verify-selectivity.mjs
 * Requires: api server built (dist/index.mjs), GEMINI_API_KEY in .env.
 */

import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.resolve(__dirname, "../../lib/db/package.json"));
const { Client } = require("pg");

const PORT = process.env.TEST_PORT || "6011";
const BASE = "http://localhost:" + PORT;
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres@127.0.0.1:5432/orion";
const PROOF_FILE = path.join(__dirname, "verify-proof.json");

const ORG = "acme-org-id";
const OWNER = "admin-user-id";
const COMPANY_ID = "acme-databricks"; // rich Wikipedia, zero repo facts after cleanup
const COMPANY_NAME = "Databricks";

const H = {
  "content-type": "application/json",
  "x-dev-user-id": OWNER,
  "x-dev-org-id": ORG,
  "x-dev-role": "owner",
};

const SESSION_BODY = {
  planType: "sales_discovery",
  title: "Databricks market research",
  objective: "Map Databricks market positioning, funding history, and target segments for executive planning.",
  companyId: COMPANY_ID,
  companyName: COMPANY_NAME,
};

let server = null;
let serverLog = "";
let db = null;

const proof = {
  meta: {
    runId: new Date().toISOString(),
    org: ORG,
    companyId: COMPANY_ID,
    companyName: COMPANY_NAME,
    port: PORT,
    databaseUrl: DATABASE_URL.replace(/\/\/[^/@]+@/, "//***@"),
    note:
      "Live Apollo org data for this company contradicts Wikipedia (Employees 11,000 vs 10,000), which correctly triggers synthesis. Apollo is stripped (returning empty) to exercise the no-contradiction no-trigger path deterministically.",
  },
  phases: {},
  checks: {},
};

async function pg() {
  if (!db) {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  }
  return db;
}

function api(method, url, body) {
  return fetch(BASE + url, {
    method,
    headers: H,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(res) {
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, data };
}

async function waitForReady(timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(BASE + "/api/healthz");
      if (res.status >= 200 && res.status < 400) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("API server not ready in time.\n" + serverLog);
}

async function startServer(envOverrides) {
  server = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: __dirname,
    env: { ...process.env, ...envOverrides, NODE_ENV: "development", PORT, DATABASE_URL, JWT_SECRET: "orion-test-secret" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  serverLog = "";
  server.stdout.on("data", (d) => {
    serverLog += d.toString();
  });
  server.stderr.on("data", (d) => {
    serverLog += d.toString();
  });
  await waitForReady();
}

function stopServer() {
  if (server) {
    try {
      server.kill();
    } catch {}
    server = null;
  }
}

async function createAndWait() {
  const createRes = await json(await api("POST", "/api/research/sessions", SESSION_BODY));
  if (createRes.status !== 201) {
    throw new Error("create failed " + createRes.status + ": " + JSON.stringify(createRes.data));
  }
  const id = createRes.data.data.id;
  const deadline = Date.now() + 420_000;
  let session = createRes.data.data;
  while (
    !["complete", "completed", "no_findings", "failed", "error"].includes(session.status) &&
    Date.now() < deadline
  ) {
    await new Promise((r) => setTimeout(r, 2500));
    const poll = await json(await api("GET", "/api/research/sessions/" + id));
    if (poll.status === 200) session = poll.data.data;
  }
  return { id, session };
}

async function sessionFacts(sessionId) {
  const c = await pg();
  const callLog = await c.query(
    "SELECT provider_name, call_type, credit_cost FROM provider_call_log WHERE org_id = $1 AND investigation_id = $2 ORDER BY created_at",
    [ORG, sessionId],
  );
  const geminiEvidence = await c.query(
    "SELECT id FROM evidence WHERE org_id = $1 AND investigation_id = $2 AND provider_name = 'gemini-synthesis'",
    [ORG, sessionId],
  );
  const facts = await c.query(
    "SELECT count(*)::int AS n FROM knowledge_facts WHERE subject_id = $1 AND org_id = $2 AND archived_at IS NULL",
    [COMPANY_ID, ORG],
  );
  return { callLogRows: callLog.rows, geminiEvidenceRows: geminiEvidence.rows.length, liveFactCount: facts.rows[0].n };
}

function parseServerLog(logText) {
  const lines = String(logText).split(/\r?\n/);
  const reasons = [];
  const quotaEvents = [];
  const apolloTrace = [];
  for (const line of lines) {
    const t = line.trim();
    const m = t.match(/\[gemini-synthesis\] not triggered: (.+)/);
    if (m) reasons.push(m[1].trim());
    if (
      /429/.test(t) ||
      /retry-after/.test(t) ||
      (/\[gemini-synthesis\]/.test(t) && /API error|quota|exceeded/i.test(t))
    ) {
      quotaEvents.push(t);
    }
    const a = t.match(/\[apollo\] (.+)/);
    if (a) apolloTrace.push(a[1].trim());
    const n = t.match(/\[gemini-synthesis\] no GEMINI_API_KEY.*/);
    if (n) reasons.push("NO_GEMINI_KEY_DRY_PHASE");
  }
  return { reasons: [...new Set(reasons)], quotaEvents, apolloTrace };
}

/**
 * Read the session's persisted event stream for the Web Intelligence Agent's
 * coverage signals.  These are NOT console output — the engine pushes them via
 * `pushEvent` (engine.ts) and the orchestrator persists them into the
 * research_sessions.events column (orchestrator.ts onStatus), so they can only
 * be read from the DB.  Exact engine phrasing to keep the matcher in sync
 * (engine.ts):
 *   `Gathered ${n} live evidence record(s) from ${providers.join(" + ")} for "${target}"`   (company fan-out)
 *   `Gathered ${n} recent news article(s) from ${providers.join(" + ")} for "${target}"`     (tavily news layer)
 */
async function extractGatherEvents(sessionId) {
  const c = await pg();
  const row = await c.query("SELECT events FROM research_sessions WHERE id = $1 AND org_id = $2", [sessionId, ORG]);
  const events = row.rows[0] && Array.isArray(row.rows[0].events) ? row.rows[0].events : [];
  const gather = [];
  for (const ev of events) {
    if (ev.event !== "Web Intelligence Agent" || typeof ev.detail !== "string" || !ev.detail.startsWith("Gathered ")) {
      continue;
    }
    const m = ev.detail.match(
      /^Gathered \d+ (?:live evidence record\(s\)|recent news article\(s\)) from (.+?) for "([^"]+)"$/,
    );
    if (m) gather.push({ providers: m[1].trim(), target: m[2], detail: ev.detail });
  }
  return gather;
}

/** Dry phase: prove the candidate produces ZERO contradictions with no Gemini spend. */
async function phaseDry() {
  console.log("PHASE D (dry, Gemini stripped): " + COMPANY_ID + " ...");
  await startServer({ GEMINI_API_KEY: "", APOLLO_API_KEY: "" });
  const { id, session } = await createAndWait();
  sessionIds.push(id);
  const contradictions = (session.contradictions || []).map((c) => ({
    title: c.title,
    detail: c.detail,
    category: c.category,
    label: c.label,
    candidateValue: c.candidateValue,
    existingValue: c.existingValue,
  }));
  const log = parseServerLog(serverLog);
  const facts = await sessionFacts(id);
  const gatherEvents = await extractGatherEvents(id);
  console.log("  contradictions: " + contradictions.length);
  for (const c of contradictions) console.log("    - " + c.title + " :: " + (c.detail || ""));

  proof.phases.dry = {
    sessionId: id,
    contradictions,
    contradictionCount: contradictions.length,
    callLogRows: facts.callLogRows,
    liveFactCount: facts.liveFactCount,
    gatherEvents,
    apolloTrace: log.apolloTrace,
  };
  stopServer();

  if (contradictions.length > 0) {
    throw new Error("DRY PHASE FAILED: candidate produced contradictions; aborted before any Gemini spend.");
  }
  console.log("  Dry phase PASS: zero contradictions, zero Gemini spend.");
}

/** Proof phase: ONE Gemini-enabled session; assert genuine no-trigger. */
async function phaseProof() {
  console.log("PHASE P (proof, Gemini enabled, Apollo stripped): " + COMPANY_ID + " ...");
  await startServer({ APOLLO_API_KEY: "" });
  const { id, session } = await createAndWait();
  sessionIds.push(id);
  const contradictions = (session.contradictions || []).length;
  const facts = await sessionFacts(id);
  const parsed = parseServerLog(serverLog);
  const gatherEvents = await extractGatherEvents(id);

  const geminiCallRows = facts.callLogRows.filter((r) => r.provider_name === "gemini-synthesis");
  const reasonText = parsed.reasons.find((r) => r !== "NO_GEMINI_KEY_DRY_PHASE") || null;
  const reasonFound = Boolean(reasonText);

  console.log("  provider_call_log rows: " + JSON.stringify(facts.callLogRows));
  console.log("  live knowledge_facts: " + facts.liveFactCount);
  console.log("  trigger reason: " + reasonText);
  console.log("  gather events: " + JSON.stringify(gatherEvents.map((g) => g.detail)));

  proof.phases.proof = {
    sessionId: id,
    contradictionCount: contradictions,
    callLogRows: facts.callLogRows,
    geminiSynthesisRowsInCallLog: geminiCallRows.length,
    geminiSynthesisRowsInEvidence: facts.geminiEvidenceRows,
    liveFactCount: facts.liveFactCount,
    triggerReason: reasonText,
    gatherEvents,
    apolloTrace: parsed.apolloTrace,
    quotaEvents: parsed.quotaEvents,
  };

  proof.checks.callLog = { ok: geminiCallRows.length === 0, value: geminiCallRows.length };
  proof.checks.evidence = { ok: facts.geminiEvidenceRows === 0, value: facts.geminiEvidenceRows };
  proof.checks.trigger = {
    ok: reasonFound,
    expected: "No unresolved contradictions, no explicit synthesis request, and sufficient provider coverage.",
    value: reasonText,
  };
  proof.checks.noQuota = { ok: parsed.quotaEvents.length === 0, value: parsed.quotaEvents };

  const results = [];
  for (const [k, v] of Object.entries(proof.checks)) results.push(k + "=" + (v.ok ? "PASS" : "FAIL"));
  console.log("  checks: " + results.join("  "));
  stopServer();
}

/** Persist the fully-gathered proof to verify-proof.json BEFORE cleanup. */
async function saveProof(p) {
  await fs.promises.writeFile(PROOF_FILE, JSON.stringify(p, null, 2), "utf8");
  console.log("  Verification proof saved to " + PROOF_FILE + " (pre-cleanup).");
}

/** Cleanup strictly last: removes this run's sessions/calls/evidence/facts/links/notifications. */
async function cleanup(sessionIds) {
  const c = await pg();
  try {
    for (const sid of sessionIds) {
      await c.query("DELETE FROM notifications WHERE org_id = $1 AND entity_id = $2", [ORG, sid]);
      await c.query("DELETE FROM provider_call_log WHERE investigation_id = $1", [sid]);
      await c.query("DELETE FROM fact_evidence WHERE evidence_id IN (SELECT id FROM evidence WHERE investigation_id = $1)", [sid]);
      await c.query("DELETE FROM evidence WHERE investigation_id = $1", [sid]);
      await c.query("DELETE FROM research_sessions WHERE id = $1", [sid]);
    }
    await c.query(
      "DELETE FROM fact_evidence WHERE fact_id IN (SELECT id FROM knowledge_facts WHERE subject_id = $1 AND org_id = $2)",
      [COMPANY_ID, ORG],
    );
    await c.query("DELETE FROM knowledge_facts WHERE subject_id = $1 AND org_id = $2", [COMPANY_ID, ORG]);
    await c.end();
  } catch (err) {
    console.error("Cleanup failed:", err.message);
  }
  stopServer();
}

let exitCode = 0;
const sessionIds = [];
// Leftover notification from the earlier failed Databricks run (session already deleted).
const PRIOR_SESSION_ID = "3a38bc5c-0c86-415d-9482-cf9caf13c25b";
if (PRIOR_SESSION_ID) sessionIds.push(PRIOR_SESSION_ID);
try {
  console.log("=== running dry phase ===");
  await phaseDry();
  console.log("=== running proof phase ===");
  await phaseProof();
  sessionIds.push(proof.phases.dry.sessionId, proof.phases.proof.sessionId);

  const allOk = Object.values(proof.checks).every((c) => c.ok);
  if (!allOk) throw new Error("selectivity checks failed");
  console.log("SELECTIVITY PASS: genuine trigger decline, zero gemini rows, no 429.");
} catch (err) {
  console.error("FAILED: " + err.message);
  exitCode = 1;
} finally {
  try {
    await saveProof(proof);
  } catch (err) {
    console.error("Could not save verify-proof.json: " + err.message);
    exitCode = 1;
  }
  console.log("=== cleanup (strictly last) ===");
  await cleanup(sessionIds);
  console.log("RESULT: " + (exitCode === 0 ? "PASS" : "FAIL") + " (exitCode=" + exitCode + ")");
  process.exit(exitCode);
}