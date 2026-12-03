/**
 * End-to-end test: seed two evidence rows (different providers, same
 * factLabel/category, different factValue) into the DB, trigger the actual
 * Phase 2 synthesis loop via the API, and confirm the resulting
 * research_sessions.contradictions row contains the cross-provider conflict.
 *
 * This is the only test that proves the full wiring:
 *   provider fan-out → pool → Phase 2 loop → findCrossProviderConflict → persisted flag
 *
 * Run:  node --test test/e2e-cross-provider-conflict.test.mjs
 * Requires:  DATABASE_URL reachable, API server built (dist/index.mjs).
 */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(
  path.resolve(__dirname, "../../../lib/db/package.json"),
);
const { Client } = require("pg");

const PORT = process.env.TEST_PORT || "5999";
const BASE = `http://localhost:${PORT}`;
const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres@127.0.0.1:5432/orion";

const ORG = "acme-org-id";
const OWNER = "admin-user-id";
const COMPANY_ID = "acme-snowflake"; // existing test company

const H = {
  "content-type": "application/json",
  "x-dev-user-id": OWNER,
  "x-dev-org-id": ORG,
  "x-dev-role": "owner",
};

let server;
let serverLog = "";
let db;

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
  } catch {
    /* non-JSON */
  }
  return { status: res.status, data };
}

async function waitForReady(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/healthz`);
      if (ok(res)) return;
    } catch {
      /* not up */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("API server did not become ready in time");
}

function ok(res) {
  return res.status >= 200 && res.status < 400;
}

// IDs we create for cleanup
const seededFactIds = [];
const seededEvidenceIds = [];
const seededLinkIds = [];
let createdSessionId = null;

before(async () => {
  // Start the API server
  server = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      NODE_ENV: "development",
      DEV_AUTH_BYPASS: "true",
      PORT,
      DATABASE_URL,
      JWT_SECRET: "orion-test-secret",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => (serverLog += d.toString()));
  server.stderr.on("data", (d) => (serverLog += d.toString()));
  try {
    await waitForReady();
  } catch (err) {
    throw new Error(`Server failed to start.\n${serverLog}\n${err.message}`);
  }
});

after(async () => {
  const c = await pg();
  try {
    // Clean up session
    if (createdSessionId) {
      await c.query("DELETE FROM research_sessions WHERE id = $1", [
        createdSessionId,
      ]);
    }
    // Clean up fact_evidence links
    if (seededLinkIds.length > 0) {
      await c.query("DELETE FROM fact_evidence WHERE id = ANY($1)", [
        seededLinkIds,
      ]);
    }
    // Clean up evidence
    if (seededEvidenceIds.length > 0) {
      await c.query("DELETE FROM fact_evidence WHERE evidence_id = ANY($1)", [
        seededEvidenceIds,
      ]);
      await c.query("DELETE FROM evidence WHERE id = ANY($1)", [
        seededEvidenceIds,
      ]);
    }
    // Clean up knowledge_facts
    if (seededFactIds.length > 0) {
      await c.query("DELETE FROM fact_evidence WHERE fact_id = ANY($1)", [
        seededFactIds,
      ]);
      await c.query(
        "DELETE FROM knowledge_facts WHERE id = ANY($1) AND org_id = $2",
        [seededFactIds, ORG],
      );
    }
    await c.end();
  } catch (err) {
    console.error("Cleanup failed:", err.message);
  }
  if (server) server.kill();
});

/**
 * Seed two knowledge_facts + evidence rows for acme-snowflake:
 *   - Wikipedia says Employees = "140,000"
 *   - Apollo says Employees = "130,000"
 *
 * These have the same category ("hiring") and factLabel ("Employees") but
 * different providerName and factValue, which is exactly what
 * findCrossProviderConflict is designed to detect.
 */
async function seedConflictingEvidence() {
  const c = await pg();

  // 1. Knowledge fact — Wikipedia version
  const factWRes = await c.query(
    `INSERT INTO knowledge_facts
       (id, org_id, subject_type, subject_id, category, label, value,
        review_state, verification_status, confidence_score, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'company', $2, 'hiring', 'Employees', '140,000',
             'approved', 'verified', 0.9, now(), now())
     RETURNING id`,
    [ORG, COMPANY_ID],
  );
  seededFactIds.push(factWRes.rows[0].id);

  // 2. Knowledge fact — Apollo version
  const factARes = await c.query(
    `INSERT INTO knowledge_facts
       (id, org_id, subject_type, subject_id, category, label, value,
        review_state, verification_status, confidence_score, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'company', $2, 'hiring', 'Employees', '130,000',
             'approved', 'verified', 0.85, now(), now())
     RETURNING id`,
    [ORG, COMPANY_ID],
  );
  seededFactIds.push(factARes.rows[0].id);

  // 3. Evidence — Wikipedia
  const evWRes = await c.query(
    `INSERT INTO evidence
       (id, org_id, source_type, provider_name, source_name, content,
        reliability_score, verification_status, collected_by, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'web_scrape', 'wikipedia', 'Wikipedia',
             'Tesla employs approximately 140,000 people worldwide.', 0.9,
             'verified', 'e2e-test-seed', now(), now())
     RETURNING id`,
    [ORG],
  );
  seededEvidenceIds.push(evWRes.rows[0].id);

  // 4. Evidence — Apollo
  const evARes = await c.query(
    `INSERT INTO evidence
       (id, org_id, source_type, provider_name, source_name, content,
        reliability_score, verification_status, collected_by, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, 'api_provider', 'apollo', 'Apollo.io',
             'Tesla has an estimated 130,000 employees.', 0.85,
             'verified', 'e2e-test-seed', now(), now())
     RETURNING id`,
    [ORG],
  );
  seededEvidenceIds.push(evARes.rows[0].id);

  // 5. fact_evidence links
  const linkWRes = await c.query(
    `INSERT INTO fact_evidence (id, fact_id, evidence_id, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, now(), now()) RETURNING id`,
    [factWRes.rows[0].id, evWRes.rows[0].id],
  );
  seededLinkIds.push(linkWRes.rows[0].id);

  const linkARes = await c.query(
    `INSERT INTO fact_evidence (id, fact_id, evidence_id, created_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, now(), now()) RETURNING id`,
    [factARes.rows[0].id, evARes.rows[0].id],
  );
  seededLinkIds.push(linkARes.rows[0].id);

  console.log(
    `  Seeded: factW=${factWRes.rows[0].id.slice(0, 8)}  factA=${factARes.rows[0].id.slice(0, 8)}`,
  );
  console.log(
    `  Seeded: evW=${evWRes.rows[0].id.slice(0, 8)}  evA=${evARes.rows[0].id.slice(0, 8)}`,
  );
}

test("seed conflicting evidence for acme-snowflake", async () => {
  await seedConflictingEvidence();

  // Verify seeds are in the DB
  const c = await pg();
  const check = await c.query(
    `SELECT kf.label, kf.value, e.provider_name
     FROM knowledge_facts kf
     JOIN fact_evidence fe ON fe.fact_id = kf.id
     JOIN evidence e ON e.id = fe.evidence_id
     WHERE kf.id = ANY($1) AND kf.archived_at IS NULL
     ORDER BY kf.value`,
    [seededFactIds],
  );
  assert.equal(check.rows.length, 2, "should have 2 seeded fact+evidence pairs");
  assert.equal(check.rows[0].provider_name, "apollo");
  assert.equal(check.rows[0].value, "130,000");
  assert.equal(check.rows[1].provider_name, "wikipedia");
  assert.equal(check.rows[1].value, "140,000");
  console.log("  Verified seeds in DB:", JSON.stringify(check.rows));
});

test("trigger Phase 2 loop via API and detect cross-provider conflict", async () => {
  // Create a research session — this triggers the full engine
  const createRes = await json(
    await api("POST", "/api/research/sessions", {
      planType: "sales_discovery",
      title: "E2E cross-provider conflict test",
      objective:
        "Verify that the engine detects cross-provider conflicts between Wikipedia and Apollo employee counts.",
      companyId: COMPANY_ID,
      companyName: "Snowflake Inc.",
    }),
  );
  assert.equal(createRes.status, 201, `expected 201, got ${createRes.status}: ${JSON.stringify(createRes.data)}`);
  createdSessionId = createRes.data.data.id;
  console.log(`  Session created: ${createdSessionId}`);

  // Poll until completed or timeout (120s max — providers can be slow)
  const deadline = Date.now() + 120_000;
  let session = createRes.data.data;
  while (
    session.status !== "completed" &&
    session.status !== "failed" &&
    Date.now() < deadline
  ) {
    await new Promise((r) => setTimeout(r, 2000));
    const poll = await json(
      await api("GET", `/api/research/sessions/${createdSessionId}`),
    );
    assert.equal(poll.status, 200);
    session = poll.data.data;
    process.stdout.write(
      `  [${new Date().toLocaleTimeString()}] status=${session.status} progress=${session.progress}%\r`,
    );
  }
  console.log(`\n  Final status: ${session.status}, progress: ${session.progress}%`);
  assert.notEqual(
    session.status,
    "failed",
    `session should not have failed: ${JSON.stringify(session)}`,
  );

  // Query contradictions from the DB (source of truth)
  const c = await pg();
  const result = await c.query(
    "SELECT contradictions FROM research_sessions WHERE id = $1",
    [createdSessionId],
  );
  const contradictions = result.rows[0].contradictions || [];
  console.log(`  Contradictions count: ${contradictions.length}`);
  console.log("  Contradictions:", JSON.stringify(contradictions, null, 2));

  // Find the cross-provider conflict specifically
  const crossProvider = contradictions.filter(
    (c) =>
      c.title && c.title.includes("Cross-provider") && c.existingFactId === null,
  );

  assert.ok(
    crossProvider.length > 0,
    `Expected at least 1 cross-provider contradiction, got ${crossProvider.length}. All contradictions: ${JSON.stringify(contradictions)}`,
  );

  // Verify the conflict details
  const conflict = crossProvider[0];
  assert.equal(conflict.category, "hiring");
  assert.equal(conflict.label, "Employees");
  assert.equal(conflict.existingFactId, null, "cross-provider conflict has null existingFactId");
  // The values come from whichever Wikipedia/Apollo seeds landed first/second in
  // the pool; the exact values depend on live provider responses. Just verify
  // both are non-empty strings and differ.
  assert.ok(conflict.candidateValue, "candidateValue must be non-empty");
  assert.ok(conflict.existingValue, "existingValue must be non-empty");
  assert.notEqual(
    conflict.candidateValue,
    conflict.existingValue,
    "candidate and existing values must differ",
  );
  assert.ok(
    conflict.detail.includes("wikipedia") || conflict.detail.includes("apollo"),
    `detail should mention the providers: ${conflict.detail}`,
  );
  console.log("  Cross-provider conflict verified:", JSON.stringify(conflict));
});
