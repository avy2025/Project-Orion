/**
 * Business-rule integration tests (node:test, Node ≥20).
 *
 * Spawns the built API server (dist/index.mjs) on an ephemeral port against
 * the local PostgreSQL instance and exercises the SRS business rules over
 * HTTP using the development auth bypass headers.
 *
 * Rules covered here:
 *   - BR-SW-03  every fact must be traceable to ≥1 Evidence object
 *   - BR-SW-16  RBAC enforced consistently (viewer cannot create facts)
 *   - FR-KR-03  approval workflow discovered → approved → archived
 *   - BR-SW-12  archive-not-delete (rejected facts are archived, not deleted)
 *   - BR-SW-02  AI-generated outreach cannot be sent without approval
 *
 * Run:  node --test test/business-rules.test.mjs   (requires the API built and
 *       DATABASE_URL reachable; NODE_ENV=development for the auth bypass).
 */

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// `pg` is a transitive dep of the workspace db package; resolve it there since
// the api-server bundle inlines its own copy.
const require = createRequire(path.resolve(__dirname, "../../../lib/db/package.json"));
const { Client } = require("pg");

const PORT = process.env.TEST_PORT || "5999";
const BASE = `http://localhost:${PORT}`;
const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres@127.0.0.1:5432/orion";

const ORG = "acme-org-id";
const OWNER = "admin-user-id";
const VIEWER = "viewer-user-id";

const H = {
  "content-type": "application/json",
  "x-dev-user-id": OWNER,
  "x-dev-org-id": ORG,
  "x-dev-role": "owner",
};

let server;
let serverLog = "";
let db;
const createdFacts = new Set();
const createdEvidence = new Set();
const createdMessages = new Set();
const recipientStatusBackup = new Map();

function api(method, url, body, headers) {
  return fetch(BASE + url, {
    method,
    headers: { ...H, ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(res) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }
  return { status: res.status, data };
}

async function waitForReady(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/healthz`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("API server did not become ready in time");
}

async function pg() {
  if (!db) {
    db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
  }
  return db;
}

before(async () => {
  server = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: path.resolve(__dirname, ".."),
    env: {
      ...process.env,
      NODE_ENV: "development",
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
  // Hard-delete test-created rows only (these are synthetic test fixtures,
  // not "verified knowledge" that BR-SW-09/12 protect).
  try {
    const c = await pg();
    if (createdEvidence.size > 0) {
      const ev = [...createdEvidence];
      await c.query(
        "DELETE FROM fact_evidence WHERE evidence_id = ANY($1)",
        [ev],
      );
      await c.query("DELETE FROM evidence WHERE id = ANY($1)", [ev]);
    }
    if (createdFacts.size > 0) {
      const fa = [...createdFacts];
      await c.query(
        "DELETE FROM fact_evidence WHERE fact_id = ANY($1)",
        [fa],
      );
      await c.query(
        "DELETE FROM knowledge_facts WHERE id = ANY($1) AND org_id = $2",
        [fa, ORG],
      );
    }
    if (createdMessages.size > 0) {
      await c.query("DELETE FROM outreach_messages WHERE id = ANY($1)", [
        [...createdMessages],
      ]);
    }
    for (const [recipientId, status] of recipientStatusBackup) {
      await c.query(
        "UPDATE campaign_recipients SET status = $1 WHERE id = $2",
        [status, recipientId],
      );
    }
    await c.end();
  } catch (err) {
    console.error("Cleanup failed:", err.message);
  }
  if (server) server.kill();
});

async function createFactWithEvidence() {
  const res = await json(
    await api("POST", "/api/knowledge/facts", {
      fact: {
        subjectType: "company",
        subjectId: "acme-snowflake",
        category: "org_structure",
        label: `Test fact ${Date.now()}`,
        value: "value-from-test",
      },
      evidence: [
        {
          sourceType: "web_scrape",
          sourceUrl: "https://example.com/br-test",
          sourceName: "BR Test Source",
          content: "test excerpt",
        },
      ],
    }),
  );
  if (res.status === 201) {
    createdFacts.add(res.data.data.id);
    for (const e of res.data.data.evidence || []) {
      createdEvidence.add(e.id);
    }
  }
  return res;
}

test("BR-SW-03: a fact with no evidence is rejected (409)", async () => {
  const res = await json(
    await api("POST", "/api/knowledge/facts", {
      fact: {
        subjectType: "company",
        subjectId: "acme-snowflake",
        category: "org_structure",
        label: "No evidence fact",
        value: "must be rejected",
      },
    }),
  );
  assert.equal(res.status, 409);
  assert.equal(res.data.error.code, "BUSINESS_RULE_VIOLATION");
  assert.match(res.data.error.message, /Evidence/);
});

test("BR-SW-03: a bogus pre-existing evidence id does not satisfy the rule (409)", async () => {
  const res = await json(
    await api("POST", "/api/knowledge/facts", {
      fact: {
        subjectType: "company",
        subjectId: "acme-snowflake",
        category: "org_structure",
        label: "Bogus evidence id",
        value: "must be rejected",
      },
      evidenceIds: ["00000000-0000-0000-0000-000000000000"],
    }),
  );
  assert.equal(res.status, 409);
  assert.equal(res.data.error.code, "BUSINESS_RULE_VIOLATION");
});

test("BR-SW-03: a fact with inline evidence is created and evidence-linked (201)", async () => {
  const res = await createFactWithEvidence();
  assert.equal(res.status, 201);
  assert.ok(res.data.data.evidence.length >= 1, "fact must carry evidence");
  assert.equal(res.data.data.evidence[0].sourceName, "BR Test Source");
  assert.equal(res.data.data.reviewState, "discovered");
});

test("FR-KR-03: approving a discovered fact sets approved/verified", async () => {
  const created = await createFactWithEvidence();
  assert.equal(created.status, 201);
  const factId = created.data.data.id;

  const res = await json(
    await api("POST", `/api/knowledge/facts/${factId}/approve`),
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.data.reviewState, "approved");
  assert.equal(res.data.data.verificationStatus, "verified");
});

test("BR-SW-12: rejecting a fact archives it, never hard-deletes it", async () => {
  const created = await createFactWithEvidence();
  assert.equal(created.status, 201);
  const factId = created.data.data.id;

  const rejected = await json(
    await api("POST", `/api/knowledge/facts/${factId}/reject`, {
      reason: "Test rejection",
    }),
  );
  assert.equal(rejected.status, 200);
  assert.equal(rejected.data.data.reviewState, "archived");
  assert.ok(rejected.data.data.archivedAt, "archivedAt must be set");
  assert.equal(rejected.data.data.modificationReason, "Test rejection");

  // Archived facts are filtered from the list view.
  const list = await json(await api("GET", "/api/knowledge/facts"));
  assert.equal(
    list.data.data.some((f) => f.id === factId),
    false,
    "archived fact must not appear in the active list",
  );

  // Approving an archived fact is a rule violation (the archived record is
  // excluded from the live lookup, so it surfaces as not-found rather than
  // being re-activatable).
  const reapprove = await json(
    await api("POST", `/api/knowledge/facts/${factId}/approve`),
  );
  assert.equal(reapprove.status, 404);
  assert.equal(reapprove.data.error.code, "NOT_FOUND");
});

test("BR-SW-16: a viewer cannot create knowledge facts (403)", async () => {
  const res = await json(
    await api(
      "POST",
      "/api/knowledge/facts",
      {
        fact: {
          subjectType: "company",
          subjectId: "acme-snowflake",
          category: "org_structure",
          label: "Viewer attempt",
          value: "denied",
        },
        evidence: [
          {
            sourceType: "web_scrape",
            sourceUrl: "https://example.com/denied",
            sourceName: "Denied Source",
          },
        ],
      },
      {
        "x-dev-user-id": VIEWER,
        "x-dev-role": "viewer",
      },
    ),
  );
  assert.equal(res.status, 403);
});

async function listDraftIds(campaignId) {
  const list = await json(
    await api(
      "GET",
      `/api/campaigns/${campaignId}/outreach?state=pending_approval`,
    ),
  );
  return new Set(list.data.data.map((m) => m.id));
}

async function generateLatestDraft(campaignId) {
  const before = await listDraftIds(campaignId);

  // Snapshot recipient statuses so cleanup can restore them.
  const recipients = await json(
    await api("GET", `/api/campaigns/${campaignId}/recipients`),
  );
  for (const r of recipients.data.data) {
    if (!recipientStatusBackup.has(r.id)) recipientStatusBackup.set(r.id, r.status);
  }

  const generated = await json(
    await api("POST", `/api/campaigns/${campaignId}/generate`),
  );
  assert.equal(generated.status, 201);
  assert.ok(generated.data.data.generated > 0, "generate must create drafts");

  // Track every message this call created so cleanup can remove them.
  const after = await listDraftIds(campaignId);
  const newIds = [...after].filter((id) => !before.has(id));
  assert.ok(newIds.length > 0, "generate must produce a pending_approval draft");
  for (const id of newIds) createdMessages.add(id);

  // Newest first (listMessages orders by createdAt desc).
  const draft = (await json(
    await api(
      "GET",
      `/api/campaigns/${campaignId}/outreach?state=pending_approval`,
    ),
  )).data.data.find((m) => newIds.includes(m.id));

  assert.ok(draft, "newest generated draft must be found");
  return draft;
}

test("BR-SW-02: AI-generated outreach cannot be sent without approval (409)", async () => {
  const campaigns = await json(await api("GET", "/api/campaigns"));
  assert.ok(campaigns.data.data.length > 0, "seed data must have a campaign");
  const campaign = campaigns.data.data[0];

  const recipients = await json(
    await api("GET", `/api/campaigns/${campaign.id}/recipients`),
  );
  assert.ok(
    recipients.data.data.length > 0,
    "seed campaign must have recipients",
  );

  const draft = await generateLatestDraft(campaign.id);

  const attempt = await json(
    await api(
      "POST",
      `/api/campaigns/${campaign.id}/messages/${draft.id}/send`,
    ),
  );
  assert.equal(attempt.status, 409);
  assert.equal(attempt.data.error.code, "BUSINESS_RULE_VIOLATION");
  assert.match(attempt.data.error.message, /approval/);
});

test("BR-SW-02 + BR-SW-16: a viewer cannot send outreach (403)", async () => {
  const campaigns = await json(await api("GET", "/api/campaigns"));
  const campaign = campaigns.data.data[0];

  const draft = await generateLatestDraft(campaign.id);

  const res = await json(
    await api(
      "POST",
      `/api/campaigns/${campaign.id}/messages/${draft.id}/send`,
      undefined,
      { "x-dev-user-id": VIEWER, "x-dev-role": "viewer" },
    ),
  );
  assert.equal(res.status, 403);
});
