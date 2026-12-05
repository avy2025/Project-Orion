/**
 * Organization-scoped admin team-member deletion integration tests.
 *
 * Run with API_TEST_DATABASE_URL set to a dedicated test database:
 *   pnpm --filter @workspace/api-server run test:admin-team-members
 */

import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(
  path.resolve(__dirname, "../../../lib/db/package.json"),
);
const { Client } = require("pg");

const DATABASE_URL = process.env.API_TEST_DATABASE_URL;
const PORT = process.env.TEST_TEAM_PORT || "6001";
const BASE = `http://localhost:${PORT}`;
const JWT_SECRET = "orion-admin-team-test-secret";
const orgId = randomUUID();
const foreignOrgId = randomUUID();
const ownerId = randomUUID();
const viewerId = randomUUID();
const memberId = randomUUID();
const protectedMemberId = randomUUID();
const foreignMemberId = randomUUID();
const teamId = randomUUID();
const foreignTeamId = randomUUID();
const createdUserIds = [ownerId, viewerId, memberId, protectedMemberId, foreignMemberId];
const createdOrgIds = [orgId, foreignOrgId];
const createdTeamIds = [teamId, foreignTeamId];

let server;
let db;
let serverLog = "";

function issueToken({ id = ownerId, tokenOrgId = orgId, role = "owner" } = {}) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    sub: id,
    org_id: tokenOrgId,
    email: `${id}@example.test`,
    name: id,
    role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const signature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

async function requestDelete(memberUserId, token = issueToken()) {
  return fetch(
    `${BASE}/api/admin/teams/${teamId}/members/${memberUserId}`,
    {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}` },
    },
  );
}

async function waitForReady(timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/api/healthz`);
      if (response.ok) return;
    } catch {
      // The server is not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`API server did not start in time.\n${serverLog}`);
}

describe(
  "admin team-member deletion tenant isolation",
  { skip: !DATABASE_URL && "Set API_TEST_DATABASE_URL to a dedicated test database." },
  () => {
    before(async () => {
      db = new Client({ connectionString: DATABASE_URL });
      await db.connect();

      await db.query(
        "INSERT INTO organizations (id, name, slug) VALUES ($1, $2, $3), ($4, $5, $6)",
        [
          orgId,
          "Team member deletion test org",
          `team-delete-${orgId}`,
          foreignOrgId,
          "Foreign team member test org",
          `team-delete-${foreignOrgId}`,
        ],
      );
      await db.query(
        `INSERT INTO users (id, org_id, email, display_name, role)
         VALUES
           ($1, $2, $3, 'Test owner', 'owner'),
           ($4, $2, $5, 'Test viewer', 'viewer'),
           ($6, $2, $7, 'Removable member', 'viewer'),
           ($8, $2, $9, 'Protected member', 'viewer'),
           ($10, $11, $12, 'Foreign member', 'viewer')`,
        [
          ownerId,
          orgId,
          `${ownerId}@example.test`,
          viewerId,
          `${viewerId}@example.test`,
          memberId,
          `${memberId}@example.test`,
          protectedMemberId,
          `${protectedMemberId}@example.test`,
          foreignMemberId,
          foreignOrgId,
          `${foreignMemberId}@example.test`,
        ],
      );
      await db.query(
        "INSERT INTO teams (id, org_id, name) VALUES ($1, $2, $3), ($4, $5, $6)",
        [
          teamId,
          orgId,
          "Test team",
          foreignTeamId,
          foreignOrgId,
          "Foreign team",
        ],
      );
      await db.query(
        `INSERT INTO team_members (team_id, user_id)
         VALUES ($1, $2), ($1, $3), ($1, $4), ($5, $6)`,
        [
          teamId,
          memberId,
          protectedMemberId,
          foreignMemberId,
          foreignTeamId,
          foreignMemberId,
        ],
      );

      server = spawn(process.execPath, ["dist/index.mjs"], {
        cwd: path.resolve(__dirname, ".."),
        env: {
          ...process.env,
          NODE_ENV: "development",
          DEV_AUTH_BYPASS: "false",
          PORT,
          DATABASE_URL,
          JWT_SECRET,
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      server.stdout.on("data", (chunk) => (serverLog += chunk.toString()));
      server.stderr.on("data", (chunk) => (serverLog += chunk.toString()));
      await waitForReady();
    });

    after(async () => {
      if (server) {
        const exited = new Promise((resolve) => server.once("exit", resolve));
        server.kill();
        await exited;
      }

      if (db) {
        try {
          await db.query(
            "DELETE FROM audit_logs WHERE org_id = $1 AND resource_type = 'team' AND resource_id = ANY($2)",
            [orgId, createdTeamIds],
          );
          await db.query(
            "DELETE FROM team_members WHERE team_id = ANY($1) OR user_id = ANY($2)",
            [createdTeamIds, createdUserIds],
          );
          await db.query("DELETE FROM teams WHERE id = ANY($1)", [createdTeamIds]);
          await db.query("DELETE FROM users WHERE id = ANY($1)", [createdUserIds]);
          await db.query("DELETE FROM organizations WHERE id = ANY($1)", [createdOrgIds]);
        } finally {
          await db.end();
        }
      }
    });

    test("deletes a member from a team in the caller's organization", async () => {
      const response = await requestDelete(memberId);
      assert.equal(response.status, 204);

      const { rows } = await db.query(
        "SELECT 1 FROM team_members WHERE team_id = $1 AND user_id = $2",
        [teamId, memberId],
      );
      assert.equal(rows.length, 0);
    });

    test("rejects a foreign-organization user linked to the caller's team", async () => {
      const response = await requestDelete(foreignMemberId);
      assert.equal(response.status, 404);
      const body = await response.json();
      assert.equal(body.error.code, "NOT_FOUND");

      const { rows } = await db.query(
        "SELECT 1 FROM team_members WHERE team_id = $1 AND user_id = $2",
        [teamId, foreignMemberId],
      );
      assert.equal(rows.length, 1);
    });

    test("rejects deletion from a team in another organization", async () => {
      const response = await fetch(
        `${BASE}/api/admin/teams/${foreignTeamId}/members/${foreignMemberId}`,
        {
          method: "DELETE",
          headers: { authorization: `Bearer ${issueToken()}` },
        },
      );
      assert.equal(response.status, 404);
      const body = await response.json();
      assert.equal(body.error.code, "NOT_FOUND");

      const { rows } = await db.query(
        "SELECT 1 FROM team_members WHERE team_id = $1 AND user_id = $2",
        [foreignTeamId, foreignMemberId],
      );
      assert.equal(rows.length, 1);
    });

    test("returns not found for a nonexistent team member", async () => {
      const response = await requestDelete(randomUUID());
      assert.equal(response.status, 404);
      const body = await response.json();
      assert.equal(body.error.code, "NOT_FOUND");
    });

    test("denies an authenticated user without team-management permission", async () => {
      const response = await requestDelete(
        protectedMemberId,
        issueToken({ id: viewerId, role: "viewer" }),
      );
      assert.equal(response.status, 403);

      const { rows } = await db.query(
        "SELECT 1 FROM team_members WHERE team_id = $1 AND user_id = $2",
        [teamId, protectedMemberId],
      );
      assert.equal(rows.length, 1);
    });
  },
);
