# Project Orion – Campaigns Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/campaigns`
**Stack:** React 18 + Wouter + Tailwind v3 + Lucide React + SVG (native donut chart)

---

## Figma Inspection Results

One page in Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`): Page 1 — the original dashboard SVG. No Campaigns frame present. Built from the established Project Orion design token system.

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/Campaigns.tsx` | Full AI-Powered Campaigns page — 7 campaign cards, tabs/search filtering, right-panel detail, AI score donut charts. ~490 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import Campaigns` + `<Route path="/campaigns" component={Campaigns} />`. No other pages touched. |

---

## All Sections

### Stats Strip (5 cards)
Active Campaigns (5 · "2 paused/draft"), Emails Sent (1,398 · last 30 days), Avg Open Rate (66% · ↑4pt), Avg Reply Rate (13% · ↑2pt), Meetings Booked (39 · this quarter).

### Left Area — Campaign List (col-span-8)

**Filter tabs + search bar** — All / Active 4 / Paused 1 / Draft 1 / Completed 1 tabs with live counts. Tab clicking filters the card list. Search input filters by name and segment simultaneously. Filter + ChevronDown dropdown affordance.

**7 Campaign cards** (each shows):
- Status badge (Active/Paused/Draft/Completed) with coloured icon + type badge (Email/LinkedIn/ABM/Multi-channel)
- AI Performance Score donut (SVG `strokeDasharray` circle, 0–100, black fill)
- Campaign name + segment description
- Enrolment progress bar (% enrolled of target, colour-coded by status)
- 4 metric tiles: Sent · Opens % · Replies % · Meetings
- Footer: started date + days running · next send time (green, for active campaigns)
- MoreHorizontal action menu button

| Campaign | Status | Type | AI Score |
|---|---|---|---|
| Snowflake Competitive Displacement — Q3 2026 | Active | Multi-channel | 91 |
| Enterprise ML Platform — Cortex AI Launch | Active | Email | 83 |
| Executive QBR Follow-up Sequence | Active | Email | 96 |
| Cloudflare Data Platform Expansion | Paused | ABM | 72 |
| NVIDIA AI Infrastructure — Partnership Play | Active | LinkedIn | 88 |
| Mid-Market Data Stack — Inbound Nurture | Draft | Email | 65 |
| Figma Data Team ABM — Q2 Close | Completed | ABM | 94 |

Clicking a card selects it (dark border + elevated shadow) and updates the right panel.

### Right Panel (col-span-4)

**Campaign Detail card** — selected campaign name, status + type badges, AI score donut (44px) with label, 6-cell metric grid (Enrolled/Sent/Opens/Replies/Meetings/Days), contextual action buttons: Pause (active) / Resume (paused) + Open.

**Upcoming Sends** — 3 scheduled sends with campaign name, step badge (Step 2/3/4), datetime, and contact count.

**Recent Activity** — 5 activity items with coloured icon tiles: Reply from Marcus Liu, Meeting booked with Sarah Chen, Step 3 sent to 24 contacts, Campaign paused, A/B test winner selected.

**Performance Benchmarks** — 3 double-layer progress bars comparing Project Orion metrics vs industry average: Open rate (66% vs 42%), Reply rate (13% vs 8%), Meeting rate (39% vs 28%). Each shows industry average as a ghost bar underneath the actual bar.

---

## Interactive Behaviour

- **Tab filter** — clicking any tab filters the campaign list; "All" shows all 7; status-specific tabs show only matching campaigns
- **Search** — live text filter across campaign name and segment
- **Card selection** — click any card to select it; right panel updates to show that campaign's detail; selected card gets dark border + elevated shadow
- **Empty state** — if no campaigns match the combined filter, a centred Megaphone icon + message renders

---

## Routing Summary (all routes)

| Route | Page | Status |
|---|---|---|
| `/` | `Box.tsx` — static SVG dashboard | ✅ Unchanged |
| `/intelligence` | `CompanyIntelligence.tsx` — 12 sections | ✅ Unchanged |
| `/research` | `ResearchCenter.tsx` — 11 sections | ✅ Unchanged |
| `/graph` | `Graph.tsx` — network graph | ✅ Unchanged |
| `/timeline` | `Timeline.tsx` — activity timeline | ✅ Unchanged |
| `/campaigns` | `Campaigns.tsx` — campaign manager | ✅ New |
| All others | `NotFound` 404 | — |

---

## Remaining Routes
Agents, Repository, Analytics — all still 404.
