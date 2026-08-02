# Project Orion – Timeline Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/timeline`
**Stack:** React 18 + Wouter + Tailwind v3 + Lucide React

---

## Figma Inspection Results

One page exists in the Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`): Page 1 — the original Project Orion dashboard SVG. No Timeline frame present. Page built entirely from the established Project Orion design token system.

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/Timeline.tsx` | Full Account Activity Timeline — 3-column layout, chronological event feed across 3 date groups, live kind/priority filters. ~490 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import Timeline` and `<Route path="/timeline" component={Timeline} />`. No other pages touched. |

---

## All Sections

### Stats Strip (5 cards)
Events Today (23), New Signals (8), Active Accounts (47), Critical (3), Sources Synced (12).

### Left Column — Filter Panel

1. **Date Range** — 5 quick ranges: Today (active/filled black), Last 7 days, Last 30 days, Last quarter, Custom range.

2. **Event Types** — 9 event kind toggles, each with a coloured icon tile and event count. Clicking any kind filters the center feed live. Kinds: Signal, News, Earnings, Hiring, Product, Exec Change, Funding, Competitive, Contract. "All" link resets filter.

3. **Priority** — 4 coloured dot rows: Critical (red), High (amber), Medium (blue), Low (grey).

### Center Column — Timeline Feed

**Filter pill bar** — All · Competitive · Signal · Earnings · Hiring quick-select chips. Clicking toggles filter state, synced with the left panel.

**Date group: Today (5 events)**
Each event has a coloured circular icon on a vertical connector line, then a white card with: company name + ticker tag + kind badge + priority badge, bold title, 2–3 sentence body with specific data, timestamp, source name, and "View evidence →" link. Starred/pinned events show Star/Bookmark icons.

| Event | Kind | Priority |
|---|---|---|
| Databricks POC initiated by Stripe Engineering | Competitive | Critical 📌 |
| Snowflake posts 47 new ML/AI roles | Hiring | High ⭐ |
| Snowflake Q2 FY2025 earnings beat by 8% | Earnings | High |
| Cloudflare new CDO hire signals re-evaluation | Signal | High |
| Databricks Delta Lake 4.0 announcement | Product | High |

**Date group: Yesterday (4 events)**

| Event | Kind | Priority |
|---|---|---|
| Figma raises $1B Series F at $12.5B | Funding | Medium |
| NVIDIA–Snowflake partnership expanded | Contract | Medium ⭐ |
| Salesforce evaluating Snowflake as CRM Analytics backend | Signal | Medium |
| AWS Redshift GM departs for Databricks | Exec Change | Low |

**Date group: Earlier this week (3 events)**
Cloudflare VP Data at Databricks Summit (Competitive/High), Snowflake Cortex AI GA (News/Medium), Figma posts 12 data engineering roles (Hiring/Low).

**Empty state** — If all filters eliminate every event, a centred clock icon + "No events match this filter" message + "Clear filter" link appears.

### Right Column — Activity Summary

4. **Activity — Last 7 Days** — 7-bar mini bar chart (W T F S S M T), today's bar filled black, rest grey. Shows "23 events today · ↑ 64% vs last week" below.

5. **Top Accounts** — 5 accounts ranked by event count (Snowflake 9, Stripe 6, Cloudflare 5, Databricks 4, Figma 3), each with a risk-colour dot (green/amber/red/dark red).

6. **Trending Topics** — 6 ranked topics with count and trending arrow icon (up=green, down=red): Delta Lake 12↑, ML/AI Hiring 9↑, Cortex AI 7↑, Iceberg Format 6↓, Budget Q4 5↑, Data Platform POC 4↓.

7. **Starred Events** — 2 starred event mini-cards with kind icon, company name, and truncated title. Quick-access favourites drawer.

---

## Interactive Behaviour

- **Kind filter** — clicking an event type in the left panel OR a pill in the center bar toggles that filter. Both controls stay in sync via shared `activeFilter` state.
- **Empty state** — gracefully handles zero-result filter combinations.
- **Hover states** — event cards lift shadow on hover; action buttons (MoreHorizontal) fade in; list rows highlight on hover.

---

## Design System Compliance

All tokens match the established Project Orion system. Event kind palette:

| Kind | Icon colour | Bg | Border |
|---|---|---|---|
| Signal | `#F59E0B` | `#FFFBEB` | `#FDE68A` |
| News | `#3B82F6` | `#EFF6FF` | `#BFDBFE` |
| Earnings | `#8B5CF6` | `#FAF5FF` | `#DDD6FE` |
| Hiring | `#22C55E` | `#F0FDF4` | `#BBF7D0` |
| Product | `#0EA5E9` | `#F0F9FF` | `#BAE6FD` |
| Exec Change | `#EC4899` | `#FDF2F8` | `#FBCFE8` |
| Funding | `#16A34A` | `#F0FDF4` | `#BBF7D0` |
| Competitive | `#EF4444` | `#FEF2F2` | `#FECACA` |
| Contract | `#6366F1` | `#EEF2FF` | `#C7D2FE` |

---

## Routing Summary (all routes)

| Route | Page | Status |
|---|---|---|
| `/` | `Box.tsx` — static SVG dashboard | ✅ Unchanged |
| `/intelligence` | `CompanyIntelligence.tsx` — 12 sections | ✅ Unchanged |
| `/research` | `ResearchCenter.tsx` — 11 sections | ✅ Unchanged |
| `/graph` | `Graph.tsx` — network graph | ✅ Unchanged |
| `/timeline` | `Timeline.tsx` — activity timeline | ✅ New |
| All others | `NotFound` 404 | — |

---

## Remaining Routes
Campaigns, Agents, Repository, Analytics — all still 404.
