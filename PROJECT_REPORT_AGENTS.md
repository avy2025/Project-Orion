# Project Orion – Agents Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/agents`
**Stack:** React 18 + Wouter + Tailwind v3 + Lucide React

---

## Figma Inspection Results

One page in Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`): Page 1 — the original dashboard SVG. No Agents frame present. Built from the established Project Orion design token system.

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/Agents.tsx` | Full AI Agent Fleet page — 2-column agent card grid, status tabs, resource meters, task queue, dark terminal log. ~490 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import Agents` + `<Route path="/agents" component={Agents} />`. No other pages touched. |

---

## All Sections

### Stats Strip (5 cards)
Active Agents (5 · "3 idle/queued"), Tasks Completed (22,510 · all time), Avg Accuracy (90%), Data Points (847K · processed today), Alerts Generated (23 · last 24 hours).

### Left Area — Agent Grid (col-span-8)

**Tab bar** — All / Running 5 / Idle 2 / Error 1. Live filtering. Filter dropdown + Refresh all buttons.

**8 Agent cards in a 2-column grid** — each card shows:
- Kind icon tile (colour-coded by type) + agent name + version tag
- Status badge with animated pulse dot for running agents + kind badge
- 2-line description (clipped)
- **Active task block** (running agents only): spinning loader icon, task description, ETA, purple progress bar + %
- **Error block** (error agents only): red-bordered warning with error message
- 4 metric tiles: Accuracy · Tasks/hr · Total completed · Uptime
- Footer: last run time + data source chips

| Agent | Kind | Status | Accuracy |
|---|---|---|---|
| Web Intelligence Agent v2.4.1 | Intelligence | Running | 94% |
| Data Synthesis Agent v3.1.0 | Synthesis | Running | 97% |
| Fact Verification Agent v1.8.3 | Verification | Running | 99% |
| Pipeline Signal Agent v2.0.7 | Signal | Running | 88% |
| Competitive Monitor Agent v1.5.2 | Competitive | Running | 86% |
| Contact Enrichment Agent v2.2.4 | Enrichment | Idle | 91% |
| News Monitor Agent v1.3.9 | News | Queued | 82% |
| Hiring Trend Agent v1.1.6 | Hiring | Error | 85% |

### Right Panel (col-span-4)

**Agent Detail** — selected agent name, animated status badge, version tag. 4 resource meters in a 2×2 grid with mini progress bars:
- CPU % (purple), Memory MB (blue), Accuracy % (green), Uptime % (amber)

Data sources as chip tags. Contextual action button changes by status: Pause (running) / Restart (error) / Start (idle) + View logs.

**Task Queue** — 4 pending tasks with name, assigned agent, ETA, and priority badge (HIGH red / MED blue / LOW grey).

**System Log** — Dark `#0F1117` terminal panel with 7 monospaced log lines. Each line: timestamp · coloured level tag (INFO green / WARN amber / ERROR red) · message text. "Full log →" link in header.

---

## Design Details

- Running agent status badges use `animate-pulse` on the live dot (matching the Research Center agent pattern)
- Spinning loader icon on active task headers uses `animate-spin`
- System log panel reuses the sidebar background colour (`#0F1117`) for visual consistency
- Agent kind colours are distinct from campaign type colours to avoid cross-page ambiguity
- Clicking a card selects it (dark border + elevated shadow) and updates the right detail panel

---

## Routing Summary (all routes)

| Route | Page | Status |
|---|---|---|
| `/` | `Box.tsx` — static SVG dashboard | ✅ Unchanged |
| `/intelligence` | `CompanyIntelligence.tsx` — 12 sections | ✅ Unchanged |
| `/research` | `ResearchCenter.tsx` — 11 sections | ✅ Unchanged |
| `/graph` | `Graph.tsx` — network graph | ✅ Unchanged |
| `/timeline` | `Timeline.tsx` — activity timeline | ✅ Unchanged |
| `/campaigns` | `Campaigns.tsx` — campaign manager | ✅ Unchanged |
| `/agents` | `Agents.tsx` — AI agent fleet | ✅ New |
| All others | `NotFound` 404 | — |

---

## Remaining Routes
Repository, Analytics — all still 404.
