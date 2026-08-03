# Project Orion – Repository Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/repository`
**Stack:** React 18 + Wouter + Tailwind v3 + Lucide React

---

## Figma Inspection Results

One page in Figma file (`ThnrCtOzx5LeFnx6ZSIzFA`): Page 1 — the original dashboard SVG. No Repository frame present. Built from the established Project Orion design token system.

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/Repository.tsx` | Full Content Library page — 3-column layout, folder tree, 2-col doc grid + list toggle, document preview panel. ~490 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import Repository` + `<Route path="/repository" component={Repository} />`. No other pages touched. |

---

## All Sections

### Stats Strip (5 cards)
Total Documents (247), AI-Generated (189 · 76% of library), Battle Cards (34 · 12 updated this mo), Playbooks (28 · 8 types covered), Avg AI Score (88% · content quality).

### Left Column — Folder Tree (col-span-3)

1. **Folders panel** — 7 folders with open/closed state (FolderOpen/Folder icons), doc counts, active folder highlighted in black. Clicking sets active folder and filters the center grid. Add folder "+" button in header.

2. **Tags** — 7 clickable tag chips with Tag icon: databricks, cortex-ai, competitive, pipeline-risk, enterprise, Q3-2026, templates.

3. **Recently Viewed** — 4 doc rows with kind icon tile, truncated title, click to select.

### Center Column — Document Library (col-span-6)

**Toolbar** — Full-width search input, Filter + ChevronDown button, Grid/List view toggle (icon buttons, active fills black).

**Kind filter pills** — All · Battle Card · Playbook · Brief · Template · Report · Case Study. Live filter synced with folder selection and search.

**Grid view (default) — 2-column card grid, 9 documents:**

| Doc | Kind | AI Score | Views |
|---|---|---|---|
| Databricks vs. Snowflake — 2026 Battle Card | Battle Card ⭐ | 94 | 847 |
| Snowflake Cortex AI — Sales Playbook | Playbook ⭐ | 91 | 512 |
| Stripe Engineering — Account Intelligence Brief | Research Brief | 88 | 234 |
| Q3 2026 Pipeline Review Report | Report | 96 | 1,203 |
| Executive Cold Email Templates — Snowflake | Template | 82 | 389 |
| AWS Redshift Migration — Competitive Brief | Competitive | 79 | 156 |
| Figma Data Team ABM — Win Story | Case Study ⭐ | 97 | 678 |
| Mid-Market Discovery Call Template | Template | — | 445 |
| Cloudflare Expansion — Account Playbook | Playbook | 85 | 198 |

Each grid card: kind icon tile, kind badge, title, description (clipped 2 lines), AI quality score bar + value, footer with timestamp / view count / page count.

**List view** — compact single-row format: icon tile, title + folder/pages/time, kind badge, view count, star indicator.

**Empty state** — centred FileText icon + message when no docs match combined folder + kind + search filters.

### Right Column — Document Detail (col-span-3)

4. **Document preview** — Colour-coded header bar using selected doc's kind palette, 6 placeholder skeleton lines + 3 block shapes simulating a real document. Kind badge + star + title + description below.

5. **Metadata table** — Folder, Author, Updated, Pages, Views — 5 key-value rows.

6. **Tags** — Selected doc's tag chips.

7. **AI Quality Score** — Labelled progress bar (black fill), score % on the right.

8. **Open document** — Primary black CTA button.

9. **Related Documents** — 3 other docs with kind icon, title, type · timestamp, chevron drill-down.

10. **Used By** — 3 campaigns that reference this document, with campaign icon + use-count (312×, 96×, 56×).

---

## Interactive Behaviour

- **Folder filter** — clicking a folder row sets `activeFolder`, filters the grid, toggles the open/closed folder icon
- **Kind pills** — clicking any pill filters by document type; All resets
- **Search** — live text filter across title and description
- **Grid / List toggle** — switches between 2-column card grid and compact list rows
- **Card selection** — click any card to select (dark border + shadow); right panel updates to show that doc's detail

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
| `/agents` | `Agents.tsx` — AI agent fleet | ✅ Unchanged |
| `/repository` | `Repository.tsx` — content library | ✅ New |
| All others | `NotFound` 404 | — |

---

## Remaining Routes
Analytics — last 404 route remaining.
