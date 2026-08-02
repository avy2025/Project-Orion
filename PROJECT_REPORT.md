# Project Orion – Research Center Page: Build Report

**Date:** August 2, 2026
**Artifact:** `artifacts/figma-design` · Route: `/research`
**Stack:** React 18 + Wouter + Tailwind v3 + shadcn/ui + Lucide React

---

## Figma Inspection Results

Inspected Figma file `ThnrCtOzx5LeFnx6ZSIzFA`. Frames `437:190` ("Desktop - 7") and `437:240` ("Desktop - 6.") are abstract blue-gradient portfolio backgrounds, unrelated to Project Orion. No dedicated Research Center frame exists in the Figma file. The page was built from the established design system extracted during previous sessions (design tokens, card patterns, sidebar/header components from node `742:4076`).

---

## What Was Built

### New File

| File | Purpose |
|---|---|
| `client/src/pages/ResearchCenter.tsx` | Full Research Center page — 11 sections, TypeScript, realistic mock data. ~850 lines. |

### Modified File

| File | Change |
|---|---|
| `client/src/App.tsx` | Added `import ResearchCenter` and `<Route path="/research" component={ResearchCenter} />`. No other pages touched. |

### Reused Without Modification

| Component | Reused as-is |
|---|---|
| `client/src/components/layout/Sidebar.tsx` | `<Sidebar activePage="research" />` — "Research" item highlighted |
| `client/src/components/layout/Header.tsx` | `<Header />` — identical top nav bar |

---

## All 11 Sections Implemented

### Page-level
**Stats Strip** — 5 metric cards spanning the full width: Session Duration (41 min), Sources Scanned (12), Facts Extracted (8), Accounts Flagged (3 · $4.2M ARR at risk), Confidence Score (91%).

### Left Column (col-span-3)

1. **Research Queue** — 4 queued research tasks with company name, priority badges (HIGH/MEDIUM), ETA, and time-since-queued. "Add to queue" dashed CTA at bottom. Stripe Engineering and Cloudflare flagged HIGH.

2. **Agent Status** — 4 AI agents with animated live-pulse status dots, progress bars, and elapsed durations:
   - Web Intelligence Agent — 78% · 12m 34s (running)
   - Data Synthesis Agent — 100% complete · 6m 18s
   - Fact Verification Agent — 62% · 4m 51s (running)
   - Pipeline Signal Agent — 100% complete · 3m 42s

3. **Conversation History** — 4 past research sessions (Snowflake leadership, Databricks market share, Salesforce CRM, NVIDIA AI) with company, date, message count, and completion status.

### Center Column (col-span-6)

4. **AI Chat Workspace** — Full conversational research interface. 6 messages in a live session (Snowflake vs. Databricks competitive analysis). User messages (black right-aligned bubbles), AI messages (light left-aligned), a "thinking" spinner state for the in-progress message, and source citation tags below AI responses. Pause + overflow action buttons in header.

5. **Prompt Input** — Scrollable suggested-prompt chips (3 examples), multiline textarea with AI Suggest + Deep Research secondary actions, ↵ to send hint, black send button.

6. **Research Results** — 4 structured findings with confidence bars, colored category tags (Product Risk / Pipeline Risk / Retention Signal / Competitive Response), and "View evidence" links. First card highlighted red to signal urgency.

### Right Column (col-span-3)

7. **Confidence Score** — SVG circular gauge (91%), five sub-dimension progress bars: Source Quality 96%, Data Freshness 93%, Fact Verification 85%, Coverage Depth 88%, Pipeline Accuracy 79%.

8. **Supporting Evidence** — 4 cited sources with green/amber relevance dots, verbatim quote snippets, source name + date, and external link buttons. Sources: Gartner Peer Insights, SEC EDGAR (Snowflake Q2 earnings), LinkedIn Jobs, G2 Crowd.

9. **Sources** — 6 data sources with live/stale status dots, type, record count, last-sync time. Sync All button in header.

10. **Extracted Facts** — 8 structured facts with green checkmark (verified) or amber circle (pending) icons, fact text, and category labels (Product, Funding, Signal, Switching Cost, Market).

### Full-Width Bottom

11. **Session Timeline** — 8 chronological events from the current research session. Each has a colored icon tile (black for session start, indigo for agent events, green for results, red for alerts, spinning loader for in-progress), event name, timestamp, and detail text. Vertical connector line threads through all items.

---

## Design System Compliance

All components use the exact tokens from the Figma dashboard frame:

| Token | Value used |
|---|---|
| Page background | `#F7F8FA` |
| Card bg / border / radius | `white` / `#E5E7EB` / `rounded-[12px]` |
| Card section header | `bg-[#FAFAFA]` + `border-b border-[#E5E7EB]` |
| Card shadow | `shadow-[0px_2px_4px_rgba(0,0,0,0.02)]` |
| Primary / secondary text | `#111827` / `#596374` |
| Section label | `text-[11px] font-medium uppercase tracking-[0.44px]` |
| Sidebar bg / active | `#0F1117` / `#1E2235` |
| Font | Inter |

---

## Routing Summary (all routes)

| Route | Page | Status |
|---|---|---|
| `/` | `Box.tsx` — static SVG dashboard | ✅ Unchanged |
| `/intelligence` | `CompanyIntelligence.tsx` — 12-section page | ✅ Unchanged |
| `/research` | `ResearchCenter.tsx` — 11-section page | ✅ New |
| All others | `NotFound` 404 | — |

---

## Mock Data — Current Session

**Research topic:** "Snowflake Inc. — Competitive displacement analysis vs. Databricks"
**Key finding:** 3 pipeline accounts (Stripe Engineering, Cloudflare, Figma) show active Databricks evaluation signals totalling ~$4.2M ARR at risk. Stripe Engineering is the highest-priority intervention window (30–60 days before a POC is formalized).
