/**
 * Live verification of the Gemini synthesis persistence path.
 *
 * Closes the partial-verification gap from the previous phase by making a real
 * Gemini API call and confirming, via direct DB query:
 *   - provider_call_log has a gemini-synthesis row with a real token cost
 *   - an evidence row exists with providerName "gemini-synthesis" and a
 *     non-empty rawResponse (Gemini's real output)
 *   - fact_evidence links the synthesis knowledge_fact to BOTH the synthesis
 *     evidence row AND the original conflicting evidence rows it synthesized from
 *   - a second, clean session with no contradictions produces NO gemini-synthesis row
 *
 * Ordering guarantee (the reason this script exists in its current shape):
 *   EVERY verification query is gathered into a `proof` object and persisted to
 *   verify-proof.json BEFORE cleanup() runs. Cleanup is strictly the last action —
 *   it is never interleaved with proof-gathering, and the persisted proof does not
 *   depend on post-cleanup DB state (the previously-captured fact_evidence join was
 *   degraded by cleanup removing 2 seeded evidence links before the join proof was
 *   recorded).
 *
 * Run:  node verify-gemini-synthesis.mjs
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
const BASE = `http://localhost:${PORT}`;
const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres@127.0.0.1:5432/orion";
const PROOF_FILE = path.join(__dirname, "verify-proof.json");

const ORG = "acme-org-id"; // org that owns the seeded test companies
const OWNER = "admin-user-id";
const COMPANY_ID = "acme-snowflake"; // existing test company (conflict session)
const CLEAN_COMPANY_ID = "acme-stripe"; // zero-fact company => no contradictions

const H = {
  "content-type": "application/json",
  "x-dev-user-id": OWNER,
  "x-dev-org-id": ORG,
  "x-dev-role": "owner",
};

let server;
let serverLog = "";
let db;
let seededFactIds = [];
let seededEvidenceIds = [];
let seededLinkIds = [];
let conflictSessionId = null;
let cleanSessionId = null;

// Every verification query accumulates here and is persisted to PROOF_FILE
// BEFORE cleanup() runs anywhere.
const proof = {
  meta: {
    runId: new Date().toISOString(),
    org: ORG,
    companyId: COMPANY_ID,
    cleanCompanyId: CLEAN_COMPANY_ID,
    port: PORT,
    databaseUrl: DATABASE_URL.replace(/\/\/[^/@]+@/, "//***@"),
    rateLimitErrors: [],
  },
  seeds: null,
  conflict: null,
  clean: null,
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
      const res = await fetch(`${BASE}/api/healthz`);
      if (res.status >= 200 && res.status < 400) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`API server not ready in time.\n${serverLog}`);
}

async function seedConflictingEvidence() {
  const c = await pg();
  const fw = await c.query(
    `INSERT INTO knowledge_facts
      (id, org_id, subject_type, subject_id, category, label, value,
       review_state, verification_status, confidence_score, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'company', $2, 'hiring', 'Employees', '140,000',
             'approved', 'verified', 0.9, now(), now()) RETURNING id`,
    [ORG, COMPANY_ID],
  );
  seededFactIds.push(fw.rows[0].id);
  const fa = await c.query(
    `INSERT INTO knowledge_facts
      (id, org_id, subject_type, subject_id, category, label, value,
       review_state, verification_status, confidence_score, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'company', $2, 'hiring', 'Employees', '130,000',
             'approved', 'verified', 0.85, now(), now()) RETURNING id`,
    [ORG, COMPANY_ID],
  );
  seededFactIds.push(fa.rows[0].id);
  const evW = await c.query(
    `INSERT INTO evidence
      (id, org_id, source_type, provider_name, source_name, content,
       reliability_score, verification_status, collected_by, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'web_scrape', 'wikipedia', 'Wikipedia',
             'Tesla employs approximately 140,000 people worldwide.', 0.9,
             'verified', 'e2e-test-seed', now(), now()) RETURNING id`,
    [ORG],
  );
  seededEvidenceIds.push(evW.rows[0].id);
  const evA = await c.query(
    `INSERT INTO evidence
      (id, org_id, source_type, provider_name, source_name, content,
       reliability_score, verification_status, collected_by, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'api_provider', 'apollo', 'Apollo.io',
             'Tesla has an estimated 130,000 employees.', 0.85,
             'verified', 'e2e-test-seed', now(), now()) RETURNING id`,
    [ORG],
  );
  seededEvidenceIds.push(evA.rows[0].id);
  const lW = await c.query(
    `INSERT INTO fact_evidence (id, fact_id, evidence_id, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, now(), now()) RETURNING id`,
    [fw.rows[0].id, evW.rows[0].id],
  );
  seededLinkIds.push(lW.rows[0].id);
  const lA = await c.query(
    `INSERT INTO fact_evidence (id, fact_id, evidence_id, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, now(), now()) RETURNING id`,
    [fa.rows[0].id, evA.rows[0].id],
  );
  seededLinkIds.push(lA.rows[0].id);
  console.log(`  Seeded conflict: evW=${evW.rows[0].id.slice(0,8)} evA=${evA.rows[0].id.slice(0,8)}`);
}

async function createAndWait(body) {
  const createRes = await json(await api("POST", "/api/research/sessions", body));
  if (createRes.status !== 201) {
    throw new Error(`create failed ${createRes.status}: ${JSON.stringify(createRes.data)}`);
  }
  const sessionId = createRes.data.data.id;
  const deadline = Date.now() + 420_000;
  let session = createRes.data.data;
  while (
    session.status !== "complete" &&
    session.status !== "completed" &&
    session.status !== "no_findings" &&
    session.status !== "failed" &&
    session.status !== "error" &&
    Date.now() < deadline
  ) {
    await new Promise((r) => setTimeout(r, 2500));
    const poll = await json(await api("GET", `/api/research/sessions/${sessionId}`));
    if (poll.status === 200) {
      session = poll.data.data;
      process.stdout.write(`  [${new Date().toLocaleTimeString()}] status=${session.status} progress=${session.progress}%\r`);
    }
  }
  console.log(`\n  Final status: ${session.status}`);
  return { sessionId, session };
}

async function startServer() {
  try {
    fs.rmSync(path.join(__dirname, "server-live.log"), { force: true });
  } catch {}
  server = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: __dirname,
    env: {
      ...process.env,
      NODE_ENV: "development",
      PORT,
      DATABASE_URL,
      JWT_SECRET: "orion-test-secret",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => {
    serverLog += d.toString();
    try {
      fs.appendFileSync(path.join(__dirname, "server-live.log"), d.toString());
    } catch {}
  });
  server.stderr.on("data", (d) => {
    serverLog += d.toString();
    try {
      fs.appendFileSync(path.join(__dirname, "server-live.log"), d.toString());
    } catch {}
  });
  await waitForReady();
}

/**
 * Gather + assert ALL conflict-session proof queries into `result` and print the
 * human-readable checks. No data is mutated here — cleanup runs later, in finally.
 */
async function verifyConflictSession(session) {
  const c = await pg();
  const sessionId = session.id;
  const contradictions = session.contradictions || [];
  const result = {
    sessionId,
    contradictionCount: contradictions.length,
    contradictions,
    providerCallLogRows: [],
    synthEvidenceRows: [],
    linkRows: [],
    checks: {},
    geminiTextExcerpt: "",
  };
  console.log(`  Contradictions detected: ${contradictions.length}`);
  console.log("  Contradictions:", JSON.stringify(contradictions, null, 2));

  // 3a. provider_call_log gemini-synthesis row with real token cost
  const callLog = await c.query(
    `SELECT provider_name, call_type, credit_cost, investigation_id, created_at
     FROM provider_call_log
     WHERE org_id = $1 AND provider_name = 'gemini-synthesis' AND investigation_id = $2
     ORDER BY created_at DESC`,
    [ORG, sessionId],
  );
  result.providerCallLogRows = callLog.rows;
  console.log("\n  provider_call_log gemini-synthesis rows:", JSON.stringify(callLog.rows, null, 2));
  if (callLog.rows.length === 0) {
    console.error("  FAIL: no gemini-synthesis row in provider_call_log for session #1");
    result.checks.callLog = { ok: false, reason: "no gemini-synthesis row" };
    throw new ProofFailure("callLog");
  }
  const cost = callLog.rows[0].credit_cost;
  if (!cost || cost <= 0) {
    console.error("  FAIL: gemini-synthesis credit_cost not a positive token count:", cost);
    result.checks.callLog = { ok: false, cost };
    throw new ProofFailure("callLogCost");
  }
  console.log(`  OK: gemini-synthesis call logged with credit_cost=${cost} (token count)`);
  result.checks.callLog = { ok: true, cost };

  // 3b. evidence row with providerName gemini-synthesis and real rawResponse
  const synthEvidence = await c.query(
    `SELECT e.id, e.provider_name, e.source_name, e.content, e.raw_response, e.reliability_score,
            e.fetched_at, kf.id AS fact_id, kf.review_state, kf."value"
     FROM evidence e
     LEFT JOIN fact_evidence fe ON fe.evidence_id = e.id
     LEFT JOIN knowledge_facts kf ON kf.id = fe.fact_id
     WHERE e.org_id = $1 AND e.provider_name = 'gemini-synthesis' AND e.investigation_id = $2
     ORDER BY e.created_at DESC LIMIT 1`,
    [ORG, sessionId],
  );
  result.synthEvidenceRows = synthEvidence.rows;
  console.log("\n  gemini-synthesis evidence row:", JSON.stringify(synthEvidence.rows, null, 2));
  if (synthEvidence.rows.length === 0) {
    console.error("  FAIL: no gemini-synthesis evidence row");
    result.checks.evidence = { ok: false, reason: "no evidence row" };
    throw new ProofFailure("evidence");
  }
  const ev = synthEvidence.rows[0];
  const raw = ev.raw_response;
  const geminiText =
    raw && typeof raw === "object" && raw.candidates?.[0]?.content?.parts?.[0]?.text
      ? raw.candidates[0].content.parts[0].text
      : (raw && typeof raw === "string" ? raw : null);
  const textLen = geminiText ? geminiText.length : 0;
  console.log(`  raw_response is object: ${typeof raw === "object" && raw !== null}`);
  console.log(`  Gemini answer text length in raw_response: ${textLen}`);
  if (!raw || textLen === 0) {
    console.error("  FAIL: raw_response is empty/stub, not a real Gemini response");
    result.checks.evidence = { ok: false, reason: "empty/stub raw_response", textLen };
    throw new ProofFailure("evidenceText");
  }
  console.log(`  OK: raw_response contains real Gemini output (${textLen} chars)`);
  result.checks.evidence = { ok: true, textLen, evidenceId: ev.id, factId: ev.fact_id };
  result.geminiTextExcerpt = geminiText.slice(0, 600);
  console.log("\n  --- Gemini synthesis output (first 600 chars) ---");
  console.log("  " + result.geminiTextExcerpt.replace(/\n/g, "\n  "));
  console.log("  ---------------------------------------------");

  // 3c. fact_evidence links: synthesis fact -> BOTH synthesis evidence AND source evidence
  const links = await c.query(
    `SELECT fe.fact_id, fe.evidence_id, e.provider_name
     FROM fact_evidence fe
     JOIN evidence e ON e.id = fe.evidence_id
     WHERE fe.fact_id IN (
       SELECT fe2.fact_id FROM fact_evidence fe2
       JOIN evidence e2 ON e2.id = fe2.evidence_id
       WHERE e2.provider_name = 'gemini-synthesis' AND e2.org_id = $1 AND e2.investigation_id = $2
     )
     ORDER BY e.provider_name`,
    [ORG, sessionId],
  );
  result.linkRows = links.rows;
  console.log("\n  fact_evidence links for the synthesis fact:");
  console.log("  " + JSON.stringify(links.rows, null, 2));
  const synthLink = links.rows.find((r) => r.provider_name === "gemini-synthesis");
  const sources = links.rows.filter((r) => r.provider_name && r.provider_name !== "gemini-synthesis");
  if (!synthLink) {
    console.error("  FAIL: synthesis evidence not linked via fact_evidence");
    result.checks.links = { ok: false, reason: "synthesis evidence not linked" };
    throw new ProofFailure("linksSynth");
  }
  console.log("  OK: synthesis evidence linked to fact", synthLink.fact_id);
  if (sources.length === 0) {
    console.error("  FAIL: synthesis fact NOT linked to any source evidence rows");
    result.checks.links = { ok: false, reason: "no source evidence linked" };
    throw new ProofFailure("linksSources");
  }
  console.log(
    `  OK: synthesis fact linked to ${sources.length} source evidence row(s): ${sources
      .map((s) => `${s.provider_name}(${s.evidence_id.slice(0, 8)})`)
      .join(", ")}`,
  );
  result.checks.links = {
    ok: true,
    synthesisEvidenceId: synthLink.evidence_id,
    linkedProviderCount: new Set(links.rows.map((r) => r.provider_name)).size,
    sourceLinkCount: sources.length,
  };
  return result;
}

/** Gather + assert the clean-session selectivity queries into `result`. */
async function verifyCleanSession(session) {
  const c = await pg();
  const sessionId = session.id;
  const cleanContradictions = session.contradictions || [];
  const result = {
    sessionId,
    contradictionCount: cleanContradictions.length,
    cleanCallLogRows: [],
    cleanEvidenceRows: [],
    checks: {},
  };
  console.log(`  Session #2 contradictions: ${cleanContradictions.length}`);
  if (cleanContradictions.length > 0) {
    console.error("  WARN: clean session unexpectedly had contradictions; selectivity check is inconclusive");
  }

  const cleanLog = await c.query(
    `SELECT provider_name, call_type, credit_cost, investigation_id
     FROM provider_call_log
     WHERE org_id = $1 AND investigation_id = $2 AND provider_name = 'gemini-synthesis'`,
    [ORG, sessionId],
  );
  result.cleanCallLogRows = cleanLog.rows;
  if (cleanLog.rows.length > 0) {
    console.error("  FAIL: gemini-synthesis row found for clean session (should be none)");
    result.checks.callLog = { ok: false, rows: cleanLog.rows };
    throw new ProofFailure("cleanCallLog");
  }
  console.log("  OK: NO gemini-synthesis provider_call_log row for clean session — selectivity confirmed");
  result.checks.callLog = { ok: true, rowCount: 0 };

  const cleanSynthEvidence = await c.query(
    `SELECT id FROM evidence WHERE org_id = $1 AND provider_name = 'gemini-synthesis' AND investigation_id = $2`,
    [ORG, sessionId],
  );
  result.cleanEvidenceRows = cleanSynthEvidence.rows;
  if (cleanSynthEvidence.rows.length > 0) {
    console.error("  FAIL: gemini-synthesis evidence found for clean session");
    result.checks.evidence = { ok: false, rows: cleanSynthEvidence.rows };
    throw new ProofFailure("cleanEvidence");
  }
  console.log("  OK: NO gemini-synthesis evidence row for clean session");
  result.checks.evidence = { ok: true, rowCount: 0 };
  console.log(`\n  Session #2 final contradictions: ${cleanContradictions.length}`);
  return result;
}

/**
 * Parse quota/rate-limit events out of the captured server log so the proof
 * records exactly what Gemini reported (status, attempt, backoff, Retry-After,
 * and the 429 error body) — this is what answers "which quota did we hit?".
 */
function extractRateLimitErrors(logText) {
  const lines = String(logText).split(/\r?\n/);
  const events = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const attempt = line.match(/\[gemini-synthesis\] API error (\d+) \(attempt (\d+)\/(\d+)\); retrying in (\d+)ms(?:; retry-after=(\S+))?/);
    if (attempt) {
      events.push({
        kind: "attempt",
        status: Number(attempt[1]),
        attempt: Number(attempt[2]),
        maxAttempts: Number(attempt[3]),
        backoffMs: Number(attempt[4]),
        retryAfter: attempt[5] ?? null,
      });
      continue;
    }
    const finalLine = line.match(/\[gemini-synthesis\] API error \(final\) (\d+)(?::)?/);
    if (!finalLine) continue;
    const status = Number(finalLine[1]);
    const bodyLines = [];
    let depth = 0;
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j].trim();
      if (!l) continue;
      if (l.startsWith("{")) depth += 1;
      else if (l.startsWith("}")) depth -= 1;
      else if (depth === 0) break;
      bodyLines.push(l);
      if (depth <= 0) break;
    }
    let body = bodyLines.join("\n");
    try {
      body = JSON.parse(body);
    } catch {}
    const event = { kind: "final", status, body };
    const retryAfterRe = /\[gemini-synthesis\] retry-after=(\S+)/;
    for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
      const m = lines[j].match(retryAfterRe);
      if (m) {
        event.retryAfter = m[1].replace(/ \(status \d+\)$/, "");
        break;
      }
    }
    events.push(event);
  }
  return events;
}

/** Persist the fully-gathered proof to verify-proof.json BEFORE cleanup. */
async function saveProof(p) {
  await fs.promises.writeFile(PROOF_FILE, JSON.stringify(p, null, 2), "utf8");
  console.log(`\n  Verification proof captured and saved to ${PROOF_FILE} (pre-cleanup).`);
}

async function cleanup() {
  const c = await pg();
  try {
    for (const id of [conflictSessionId, cleanSessionId]) {
      if (id) await c.query("DELETE FROM research_sessions WHERE id = $1", [id]);
    }
    if (seededLinkIds.length) await c.query("DELETE FROM fact_evidence WHERE id = ANY($1)", [seededLinkIds]);
    if (seededEvidenceIds.length) {
      await c.query("DELETE FROM fact_evidence WHERE evidence_id = ANY($1)", [seededEvidenceIds]);
      await c.query("DELETE FROM evidence WHERE id = ANY($1)", [seededEvidenceIds]);
    }
    if (seededFactIds.length) {
      await c.query("DELETE FROM fact_evidence WHERE fact_id = ANY($1)", [seededFactIds]);
      await c.query("DELETE FROM knowledge_facts WHERE id = ANY($1) AND org_id = $2", [seededFactIds, ORG]);
    }
    await c.end();
  } catch (err) {
    console.error("Cleanup failed:", err.message);
  }
  if (server) server.kill();
}

class ProofFailure extends Error {}

// ─── MAIN ───────────────────────────────────────────────────────────────────
let exitCode = 0;
try {
  console.log("Starting API server...");
  await startServer();
  console.log("Server ready.");

  console.log("\n=== STEP 2: seed two-provider disagreement pair for acme-snowflake ===");
  await seedConflictingEvidence();
  const c0 = await pg();
  const check = await c0.query(
    `SELECT kf.value, e.provider_name FROM knowledge_facts kf
     JOIN fact_evidence fe ON fe.fact_id = kf.id
     JOIN evidence e ON e.id = fe.evidence_id
     WHERE kf.org_id = $1 AND kf.archived_at IS NULL ORDER BY kf.value`,
    [ORG],
  );
  console.log("  Seeded pair in DB:", JSON.stringify(check.rows));
  proof.seeds = {
    seededFactIds: seededFactIds.map((id) => id),
    seededEvidenceIds: seededEvidenceIds.map((id) => id),
    seededLinkIds: seededLinkIds.map((id) => id),
    seededPair: check.rows,
  };

  console.log("\n=== STEP 3: run session #1 (conflict) and verify Gemini persistence ===");
  const { session, sessionId } = await createAndWait({
    planType: "sales_discovery",
    title: "Gemini synthesis live verify",
    objective: "Verify the engine detects cross-provider conflicts and persists Gemini synthesis.",
    companyId: COMPANY_ID,
    companyName: "Snowflake Inc.",
  });
  conflictSessionId = sessionId;
  proof.conflict = await verifyConflictSession(session);

  // ─── STEP 4: second, clean session with no conflicts, confirm selectivity ──
  console.log("\n=== STEP 4: run session #2 (clean, no conflict) and confirm selectivity ===");
  const clean = await createAndWait({
    planType: "sales_discovery",
    title: "Gemini synthesis clean session",
    objective: "Verify Gemini is NOT called for sessions with no conflicts.",
    companyId: CLEAN_COMPANY_ID,
    companyName: "Databricks",
  });
  cleanSessionId = clean.sessionId;
  proof.clean = await verifyCleanSession(clean.session);

} catch (err) {
  if (err instanceof ProofFailure) {
    console.error("\n  Proof assertion failed — partial proof will still be saved before cleanup.");
  } else {
    console.error("\nUNEXPECTED ERROR:", err);
  }
  exitCode = 1;
} finally {
  // STRICT ORDERING: persist every gathered proof query BEFORE any cleanup step.
  // cleanup() must stay the last DB-touching action in this script.
  proof.meta.rateLimitErrors = extractRateLimitErrors(serverLog);
  try {
    await saveProof(proof);
  } catch (err) {
    console.error("  Failed to save verify-proof.json:", err.message);
    exitCode = 1;
  }

  console.log("\n=== cleanup ===");
  await cleanup();

  console.log("\n=== server log: full (trimmed per session markers) ===");
  try {
    fs.writeFileSync(path.join(__dirname, "server.log.txt"), serverLog);
    console.log("  full server log written to artifacts/api-server/server.log.txt");
  } catch {}
  const lines = serverLog.split("\n");
  const keep = [];
  for (const line of lines) {
    if (
      /gemini|synthesis|GEMINI/i.test(line) ||
      /error|Error|throw|fail|Fail|API/i.test(line) ||
      /research\/sessions/.test(line)
    ) keep.push(line.trim());
  }
  console.log("  " + keep.slice(-60).join("\n  "));
  console.log(`DONE (exitCode=${exitCode})`);
  process.exit(exitCode);
}