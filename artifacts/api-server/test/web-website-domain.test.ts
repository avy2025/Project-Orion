/**
 * Unit tests for Wikipedia infobox official-website extraction.
 *
 * These cover the raw-URL → registrable-domain derivation that lets the Apollo
 * provider resolve a plain company name to a confident (evidence-backed, not
 * guessed) domain via the infobox "Website" field.
 *
 * Run:  npx tsx --test test/web-website-domain.test.ts
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { websiteUrlFromRaw, domainFromUrl } from "../src/services/research-agent/web";

// ── websiteUrlFromRaw ──────────────────────────────────────────────────────

test("websiteUrlFromRaw: {{URL|<url>|<display>}} takes the 2nd pipe segment", () => {
  assert.equal(websiteUrlFromRaw("{{URL|https://www.tesla.com/|tesla.com}}"), "https://www.tesla.com/");
});

test("websiteUrlFromRaw: {{URL|<url>}} two-param form", () => {
  assert.equal(websiteUrlFromRaw("{{URL|https://stripe.com}}"), "https://stripe.com");
});

test("websiteUrlFromRaw: bare URL passes through", () => {
  assert.equal(websiteUrlFromRaw("https://www.databricks.com/"), "https://www.databricks.com/");
});

test("websiteUrlFromRaw: {{Official URL}} carries no inline value → null", () => {
  assert.equal(websiteUrlFromRaw("{{Official URL}}"), null);
});

test("websiteUrlFromRaw: empty → null", () => {
  assert.equal(websiteUrlFromRaw(""), null);
  assert.equal(websiteUrlFromRaw(null), null);
});

// ── domainFromUrl ──────────────────────────────────────────────────────────

test("domainFromUrl: strips scheme + www + trailing slash", () => {
  assert.equal(domainFromUrl("https://www.tesla.com/"), "tesla.com");
});

test("domainFromUrl: keeps www as a subdomain when present mid-domain", () => {
  assert.equal(domainFromUrl("https://about.stripe.com/"), "about.stripe.com");
});

test("domainFromUrl: removes path/query/port", () => {
  assert.equal(domainFromUrl("https://stripe.com/docs/api"), "stripe.com");
  assert.equal(domainFromUrl("http://databricks.com:8080/x"), "databricks.com");
});

test("domainFromUrl: no registrable domain shape → null (avoids guessing)", () => {
  assert.equal(domainFromUrl("https://localhost/x"), null);
  assert.equal(domainFromUrl("not a domain"), null);
  assert.equal(domainFromUrl(""), null);
});
