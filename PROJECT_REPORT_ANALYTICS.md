# Project Orion – Analytics Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/analytics`
**Stack:** React 18 + Wouter + Tailwind v3 + Recharts + Lucide React

---

## Figma Inspection Results

One page in Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`): Page 1 — the original dashboard SVG. No Analytics frame present. Built from the established Project Orion design token system.

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/Analytics.tsx` | Full Performance Dashboard — 3 chart rows, pipeline funnel, Recharts area/bar/pie charts, accounts table, recommended actions. ~520 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import Analytics` + `<Route path="/analytics" component={Analytics} />`. All 9 routes now wired. |

---

## All Sections

### Stats Strip (5 cards)
Total Pipeline ($47.2M · ↑12%), Win Rate (72% · ↑4pt), Avg Deal Size ($340K · ↑8%), Sales Cycle (42 days · ↓6d), Signal Coverage (89%). Each stat has a coloured trend indicator (green ↑ / red ↓).

### Row 1 — Funnel + Revenue Trend

**Pipeline Funnel (col-4)** — 6-stage visual funnel with horizontal progress bars, per-stage account count, pipeline value, and conversion percentage between each stage:
- Target → 247 accts · $47.2M (100%)
- Engaged → 134 accts · $28.1M (54% conv)
- Discovery → 78 accts · $19.4M (58% conv)
- POC/Trial → 34 accts · $11.2M (44% conv)
- Negotiation → 12 accts · $5.8M (35% conv)
- Closed Won → 7 accts · $2.4M (58% conv)

**Pipeline & Closed Revenue — Last 6 Months (col-8)** — Recharts `AreaChart` with two gradient-filled areas: total pipeline (black line, subtle fill) and closed revenue (blue line, subtle fill). Feb–Aug axis, dollar-formatted Y axis, custom tooltip.

### Row 2 — Win/Loss + Signal Performance

**Win / Loss by Competitor (col-6)** — Recharts `BarChart` with green (wins) and pink (losses) bars per competitor. Below the chart: 5 horizontal win-rate progress bars with W·L labels for Databricks (70%), AWS Redshift (82%), BigQuery (61%), Redpanda (80%), Confluent (67%).

**Signals Detected vs. Converted (col-6)** — Recharts `BarChart` showing monthly signal detection (grey) vs. conversion (purple) Feb–Jul. Below: 5 signal-type stat tiles (avg days to close + deal count) for Hiring surge (42d), Exec change (31d), Budget unlock (18d), Tool eval (67d), Funding round (55d).

### Row 3 — Accounts Table + Right Column

**Top Accounts by Pipeline Value (col-8)** — 6-row sortable-looking table with columns: Account (icon + name), Stage (coloured badge), Pipeline ($), Signals (count + Zap icon), Score (mini progress bar + number), Trend (TrendingUp/Down icon). Hover highlight on rows.

**Signal Source Attribution (col-4, top)** — Recharts `PieChart` donut (inner radius 32, outer 52) in 5 slices: LinkedIn 34%, G2 Reviews 22%, SEC EDGAR 18%, Job Boards 16%, Other 10%. Legend to the right.

**Activity Breakdown (col-4, mid)** — 5 horizontal progress bars: Signals detected (89), Research briefs (34), Campaigns sent (26), Meetings booked (39), Competitive alerts (14).

**Recommended Actions (col-4, bottom)** — 3 action cards: red urgent (Stripe Engineering POC follow-up), green (Figma expansion), blue (Cloudflare CDO re-engage).

---

## Fix Applied

`AlertTriangle` was imported from Lucide React in all other pages but omitted from the initial Analytics import list. Added after first screenshot showed a runtime error. No other issues.

---

## Complete Routing Table — All 9 Routes

| Route | Page | Status |
|---|---|---|
| `/` | `Box.tsx` — static SVG dashboard | ✅ |
| `/intelligence` | `CompanyIntelligence.tsx` — 12 sections | ✅ |
| `/research` | `ResearchCenter.tsx` — 11 sections | ✅ |
| `/graph` | `Graph.tsx` — SVG network graph | ✅ |
| `/timeline` | `Timeline.tsx` — activity timeline | ✅ |
| `/campaigns` | `Campaigns.tsx` — campaign manager | ✅ |
| `/agents` | `Agents.tsx` — AI agent fleet | ✅ |
| `/repository` | `Repository.tsx` — content library | ✅ |
| `/analytics` | `Analytics.tsx` — performance dashboard | ✅ |

**Zero 404 routes remaining.** Every sidebar item now navigates to a fully implemented page.

---

## Follow-up Tasks Proposed

Three follow-up tasks were submitted at the end of this session:

1. **Connect live data** — wire TanStack Query to the API server so all pages show real account data instead of hardcoded arrays
2. **Global command palette** — make CMD+K functional with account search, page navigation, and quick actions
3. **Mobile companion app** — Expo artifact with Intelligence and Timeline pages for on-the-go signal checking
