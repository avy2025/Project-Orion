# Project Orion – Graph Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/graph`
**Stack:** React 18 + Wouter + Tailwind v3 + SVG (native) + Lucide React

---

## Figma Inspection Results

One page exists in the Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`): Page 1 — the original 17024×1692px dashboard SVG. No Graph frame present. Page built entirely from the established Project Orion design token system.

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/Graph.tsx` | Full Account Relationship Graph page — 3-column layout, native SVG network visualization, interactive node selection. ~480 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import Graph` and `<Route path="/graph" component={Graph} />`. No other pages touched. |

---

## All Sections

### Stats Strip (5 cards)
Accounts (247), Connections (1,834), Signals (89), Clusters (12), At Risk (7). Each card has a colored icon tile matching the node type palette.

### Left Column — Filters & Legend

1. **Node Types** — Toggle filter for 4 node kinds (Account · 8, Contact · 6, Signal · 7, Opportunity · 3). Clicking a toggle dims/removes that node type from the SVG canvas in real time.

2. **Clusters** — 5 named clusters with color dots and counts: Snowflake Core, Competitor Zone, Stripe Cluster, Cloud Infra, GTM Signals. Each row has a chevron drill-down affordance.

3. **Edge Legend** — Three line styles (Strong link · solid blue, Weak link · dashed grey, Risk/competitor · solid red) plus a node size key (3 circles of increasing radius = influence level).

### Center Column — Network Graph Canvas

**SVG force-directed network** with 24 named nodes across 4 types:
- **Accounts** (blue): Snowflake, Databricks, AWS Redshift, Stripe, Cloudflare, Figma, NVIDIA, Salesforce
- **Contacts** (green): Sarah Chen, Marcus Liu, David Park, Jennifer Walsh, Tom Rodriguez, Alice Kim
- **Signals** (amber): Hiring Surge, Budget Q4, Tool Eval, Exec Change, Summit 2025, Earnings Call, G2 Reviews
- **Opportunities** (purple): Expansion ($420K), New Logo ($180K), Displacement ($320K)

**30 edges** with 3 stroke styles (strong/weak/risk) and weight-based thickness. Interactive behavior:
- Click any node → selects it, right panel updates, connected edges brighten and thicken, disconnected nodes dim
- Hover → glow ring, edges highlight
- Snowflake starts selected; dashed selection ring + highlight state shown on load

**Dot-grid background** using `radial-gradient` CSS for a professional graph paper feel. Zoom In / Zoom Out / Maximize toolbar buttons in card header.

### Right Column — Detail Panels

4. **Selected Node** — Shows title, meta description, 4 stat tiles (ARR Potential, Connections, Signals, Health Score), "View Account" action button. Snowflake Inc. default; switches when a node is clicked.

5. **Top Connections** — 3 key contacts for the selected account (Marcus Liu / Dir. Engineering, David Park / CTO Figma, Jennifer Walsh / VP Sales).

6. **Recent Signals** — 3 latest signals for the selected node with colored tag badges (Budget · green, Signal · amber, Risk · red), timestamps, and signal text.

7. **Graph Health** — 4 horizontal progress bars: Signal coverage 78%, Contact depth 62%, Competitor overlap 34%, Data freshness 91%.

---

## Design System Compliance

All tokens match the established Project Orion system:

| Token | Value |
|---|---|
| Page bg | `#F7F8FA` |
| Card bg / border / radius | `white` / `#E5E7EB` / `rounded-[12px]` |
| Card section header | `bg-[#FAFAFA]` + `border-b border-[#E5E7EB]` |
| Card shadow | `shadow-[0px_2px_4px_rgba(0,0,0,0.02)]` |
| Primary / secondary text | `#111827` / `#596374` |
| Section label | `text-[11px] font-medium uppercase tracking-[0.44px]` |

Node type palette:
- Account: fill `#EFF6FF`, stroke `#3B82F6`
- Contact: fill `#F0FDF4`, stroke `#22C55E`
- Signal: fill `#FFFBEB`, stroke `#F59E0B`
- Opportunity: fill `#FAF5FF`, stroke `#A855F7`

---

## Routing Summary (all routes)

| Route | Page | Status |
|---|---|---|
| `/` | `Box.tsx` — static SVG dashboard | ✅ Unchanged |
| `/intelligence` | `CompanyIntelligence.tsx` — 12-section page | ✅ Unchanged |
| `/research` | `ResearchCenter.tsx` — 11-section page | ✅ Unchanged |
| `/graph` | `Graph.tsx` — network graph page | ✅ New |
| All others | `NotFound` 404 | — |

---

## Remaining Routes
Timeline, Campaigns, Agents, Repository, Analytics — all still 404.
