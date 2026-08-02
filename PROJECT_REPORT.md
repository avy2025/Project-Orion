# Project Orion – Company Intelligence Page: Build Report

**Date:** August 2, 2026  
**Artifact:** `artifacts/figma-design` · Route: `/intelligence`  
**Stack:** React 18 + Wouter + TanStack Query + Tailwind v3 + shadcn/ui + Recharts + Lucide React

---

## What Was Built

### New Files Created

| File | Purpose |
|---|---|
| `client/src/components/layout/Sidebar.tsx` | Reusable dark-navy sidebar with Project Orion logo, "+ New AI Task" CTA, 9 nav items (Dashboard → Analytics), Settings and Support at bottom. Active route highlighted via Wouter `useLocation`. |
| `client/src/components/layout/Header.tsx` | Reusable top navigation bar with breadcrumb tabs (Workspaces / Recent / Pinned), CMD+K search bar, icon buttons (Bell, History, Flag), Export + Run AI action buttons, user avatar. |
| `client/src/pages/CompanyIntelligence.tsx` | Full Company Intelligence page — 12 data sections, TypeScript throughout, realistic mock data for Snowflake Inc. |

### Modified Files

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import CompanyIntelligence` and `<Route path="/intelligence" component={CompanyIntelligence} />`. Existing `/` route (Box.tsx) left untouched. |

---

## All 12 Sections Implemented

1. **Company Profile Header** — Logo avatar, company name, ticker/exchange, Active Evaluation badge, quick-stat row (website, HQ, headcount, founded, last updated), Open CRM + Run AI Brief CTAs.

2. **Key Metrics Strip** — 4 metric cards: Market Cap ($42.8B), ARR ($3.2B), Net Revenue Retention (128%), Account Owner (Sarah Jenkins). Trend indicators (↑) with color-coded sub-labels.

3. **Company Overview** — Full company description paragraph + 6-cell fact grid (Industry, Stage, Fiscal Year End, Customer Count, Fortune 500 Customers, Regions).

4. **AI Summary** — Dark-themed card (matching the existing design's dark card language). GPT-4o badge, timestamp, headline, 4 bulleted insight points with checkmark icons, Regenerate button.

5. **Technology Stack** — 6 categories (Cloud Infrastructure, Data & Analytics, DevOps, Languages, Security, CRM & Sales), each with icon, color-coded pill tags for individual tools.

6. **Leadership** — 5 people table with initials avatars, name, title, tenure date, and signal badge (New – key contact / Stable / Key Influencer / Technical Decision Maker).

7. **Funding History** — 4-row table: Date, Round, Amount, Lead Investors, Valuation, Status. Clean sortable-style layout with "Public" badge for IPO row.

8. **Hiring Trends** — Recharts `BarChart` (6 months: Feb–Jul), large headline stat (289 active postings), +34% YoY badge, Top 5 Most Active Roles sub-list with department tags and trend arrows.

9. **News Feed** — 4 articles with source + timestamp, color-coded category tags (Product Launch, Hiring Signal, Financial, Market Intelligence), external link arrow.

10. **Buying Signals** — 6 signals with severity badges (HIGH/MEDIUM/LOW), colored icon tiles, category labels, relative dates. Red/amber/gray color coding by urgency.

11. **AI Recommendations** (right column) — 3 prioritized action cards, each with title, description, Effort/Impact metadata row, CTA link. "HIGH"/"MEDIUM" priority badges.

12. **Confidence Score** (right column) — SVG circular gauge rendering **87%** (fixed to show `87% score` unambiguously). Five sub-dimension progress bars: Company Data 95%, Contact Quality 82%, Signal Freshness 91%, Funding Data 78%, Tech Stack 85%.

13. **Sources Panel** (right column) — 6 data sources with live/stale status dots, record counts, last-sync timestamps, "Connect new data source" dashed CTA.

---

## Design Fidelity

All components match the Figma design tokens extracted from the live Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`):

| Token | Value |
|---|---|
| Page background | `#F7F8FA` |
| Card background | `#FFFFFF` |
| Card border | `#E5E7EB` |
| Card header bg | `#FAFAFA` |
| Card radius | `rounded-[12px]` |
| Card shadow | `shadow-[0px_2px_4px_rgba(0,0,0,0.02)]` |
| Primary text | `#111827` / black |
| Secondary text | `#596374` |
| Green accent | `#16A34A` |
| Section label | 11px · uppercase · tracking-[0.55px] |
| Sidebar bg | `#0F1117` |
| Sidebar active | `#1E2235` |
| Font | Inter |

---

## Known Constraints

- **Dashboard (`/`) unchanged** — `Box.tsx` still renders the original 17024×1692px SVG export from the Figma file. The Company Intelligence page is a fully independent route.
- **Mock data only** — All data in `CompanyIntelligence.tsx` is static. Wiring to a real data source (CRM API, enrichment provider) is a natural next step.
- **No Figma frame for Intelligence** — The Figma file node `742:4076` contains only the Dashboard frame. The Company Intelligence page was built from design-token extraction + screenshot analysis of the full design strip.

---

## Navigation

- Clicking **Intelligence** in the sidebar navigates to `/intelligence`.
- Clicking **Dashboard** returns to `/` (existing SVG dashboard).
- All other sidebar links (`/research`, `/graph`, etc.) are wired but render the 404 page until those pages are built.
