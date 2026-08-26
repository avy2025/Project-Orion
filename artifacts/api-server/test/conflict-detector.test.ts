/**
 * Unit tests for valuesConflict / extractNumber from conflict-detector.ts.
 *
 * These import the REAL functions — no copy-paste logic.
 *
 * Run:  npx tsx --test test/conflict-detector.test.ts
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { valuesConflict, extractNumber } from "../src/services/research-agent/conflict-detector";

// ── extractNumber ──────────────────────────────────────────────────────────

test("extractNumber: plain integer", () => {
  assert.equal(extractNumber("140000"), 140000);
});

test("extractNumber: comma-formatted", () => {
  assert.equal(extractNumber("140,000"), 140000);
});

test("extractNumber: decimal", () => {
  assert.equal(extractNumber("96.8"), 96.8);
});

test("extractNumber: embedded in text", () => {
  assert.equal(extractNumber("US$96.771 billion"), 96.771);
});

test("extractNumber: no digits returns null", () => {
  assert.equal(extractNumber("Austin, Texas, U.S."), null);
});

test("extractNumber: bare comma returns null (not NaN)", () => {
  assert.equal(extractNumber("some, text"), null);
});

// ── valuesConflict: numeric ────────────────────────────────────────────────

test("numeric: 140k vs 130k employees (7.7%) -> conflict", () => {
  assert.equal(valuesConflict("140,000", "130,000"), true);
});

test("numeric: 140k vs 100k employees (40%) -> conflict", () => {
  assert.equal(valuesConflict("140,000", "100,000"), true);
});

test("numeric: 96.8B vs 94.8B revenue (2.1%) -> within threshold", () => {
  assert.equal(valuesConflict("96771000000", "94800000000"), false);
});

test("numeric: 1B vs 1.04B revenue (3.8%) -> within threshold", () => {
  assert.equal(valuesConflict("1000000000", "1040000000"), false);
});

test("numeric: identical 2003 vs 2003 -> no conflict", () => {
  assert.equal(valuesConflict("2003", "2003"), false);
});

test("numeric: formatting only 1,000 vs 1000 -> no conflict", () => {
  assert.equal(valuesConflict("1,000", "1000"), false);
});

// ── valuesConflict: text ──────────────────────────────────────────────────

test("text: HQ U.S. vs United States -> conflict", () => {
  assert.equal(valuesConflict("Austin, Texas, U.S.", "Austin, Texas, United States"), true);
});

test("text: HQ New York vs Los Angeles -> conflict", () => {
  assert.equal(valuesConflict("New York, New York, U.S.", "Los Angeles, California, U.S."), true);
});

test("text: industry Automotive vs Technology -> conflict", () => {
  assert.equal(valuesConflict("Automotive manufacturing", "Technology"), true);
});

test("text: same word different casing -> no conflict", () => {
  assert.equal(valuesConflict("Automotive", "automotive"), false);
});

test("text: trailing period -> no conflict", () => {
  assert.equal(valuesConflict("Austin, Texas", "Austin, Texas."), false);
});
