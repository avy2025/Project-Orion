---
name: figma-design artifact layout
description: Design tokens, layout conventions, and routing patterns for the figma-design artifact (Project Orion Sales Intelligence dashboard)
---

## Design Tokens (from Figma node 742:4076)

- Page bg: `#F7F8FA`
- Card bg: `#FFFFFF`, border `#E5E7EB`, radius `rounded-[12px]`, shadow `shadow-[0px_2px_4px_rgba(0,0,0,0.02)]`
- Card section header: `bg-[#FAFAFA]` with `border-b border-[#E5E7EB]`
- Primary text: black / `#111827`
- Secondary text: `#596374`
- Muted text: `#9CA3AF`
- Green accent: `#16A34A`
- Section label style: `text-[11px] font-medium uppercase tracking-[0.55px] text-[#596374]`
- Font: Inter

## Sidebar

- bg `#0F1117`, active item `#1E2235`, inactive text `#6B7280`
- Width: 260px, fixed/absolute left-0 top-0 h-screen z-40
- Main content area uses `pl-[260px]` to offset

## Layout pattern for new pages

```tsx
<div className="flex h-screen bg-[#F7F8FA] overflow-hidden">
  <Sidebar activePage="<route-name>" />
  <div className="flex flex-col flex-1 min-w-0 pl-[260px]">
    <Header />
    <main className="flex-1 overflow-y-auto">
      <div className="p-6 max-w-[1400px] mx-auto">
        {/* content */}
      </div>
    </main>
  </div>
</div>
```

## Routing

- `/` → `Box.tsx` (static SVG export, do NOT modify)
- `/intelligence` → `CompanyIntelligence.tsx` (12-section page)
- `/research` → `ResearchCenter.tsx` (11-section page, 3-column layout + full-width timeline)
- `/graph` → `Graph.tsx` (SVG force-directed network graph, 3-column layout, interactive node selection)
- `/timeline` → `Timeline.tsx` (chronological event feed, 3-column layout, filterable by kind/priority/date)
- `/campaigns` → `Campaigns.tsx` (campaign list with tabs/search, AI score donuts, right-panel detail + upcoming sends)
- `/agents` → `Agents.tsx` (2-col agent grid, status tabs, resource meters, task queue, dark terminal system log)
- `/repository` → `Repository.tsx` (3-col: folder tree, doc grid/list with kind filters, document preview panel)
- `/analytics` → `Analytics.tsx` (Recharts area/bar/pie charts, pipeline funnel, win-loss, signal attribution, accounts table)

## Key quirk

- Box.tsx displays the raw 17024×1692px Figma SVG export. Must have `maxWidth: "none"` inline style on the `<img>` tag — Tailwind preflight resets img max-width to 100%, which collapses it.

**Why:** Tailwind v3 preflight sets `img { max-width: 100% }`. Without the override, a 17024px SVG renders at 0px effective height.
