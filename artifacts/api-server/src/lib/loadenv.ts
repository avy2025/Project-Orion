/**
 * Local development secrets loader.
 *
 * Loads the repo-root `.env` file (if present) into `process.env` using dotenv,
 * so API keys persist across sessions without a manual shell export. Anchored to
 * the workspace root (the directory containing `pnpm-workspace.yaml`) so it works
 * regardless of the current working directory (pnpm runs package scripts from the
 * package folder, not the repo root).
 *
 * dotenv NEVER overrides an existing value, so a secret already present in the
 * real environment (a shell export, or Replit Secrets at deploy time) always wins
 * over the local `.env` file. Import this module FIRST, before any module that
 * reads `process.env`.
 */

import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import path from "node:path";

export function loadLocalEnv(): void {
  let dir = process.cwd();
  for (;;) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) break;
    const parent = path.dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
  loadEnv({ path: path.join(dir, ".env") });
}

loadLocalEnv();
