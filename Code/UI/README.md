# NJ Automation — Building Management System · UI

Desktop HMI/SCADA front-end for the NJ Construction Automation System (DIMO internship project).
This repository contains **the user interface only**. It runs on sample data; no backend, database or
controller connection exists yet. See `docs/` for the full explanation.

## Stack

| Layer | Technology | Role |
|---|---|---|
| Desktop shell | Electron *(added in the integration phase)* | Hosts the UI in a Windows window |
| Framework | Next.js 14 (App Router) + React 18 + TypeScript | Pages, routing, components, type safety |
| Styling | Tailwind CSS + CSS variables | Dark/light themes from one set of design tokens |
| Charts | Apache ECharts | History and Daily consumption charts |
| Icons | lucide-react + custom SVG kits | UI icons; water-equipment and alarm illustrations |
| Backend (later) | Python FastAPI + InfluxDB | Live data, history, alarms, schedules |

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static export to ./out (what Electron will load)
npm run typecheck
```

## Screens (routes)

| Route | Screen |
|---|---|
| `/` | Main menu |
| `/energy/` | Electrical meters + consumption summaries |
| `/water/` | Tank, pump, valve, sump, water meter |
| `/alarms/` | Alarm list, server-room setpoints, alarm log |
| `/schedule/` | Maintenance calendar + create dialog |
| `/history/` | Trends: source list + chart |
| `/history/daily/` | Daily consumption: KPIs, charts, report |

## Folder map

```
src/
  app/                 one folder per route (page.tsx = screen), layout.tsx, globals.css (theme tokens + styles)
  components/
    shell/             AppShell, TitleBar, LiveRail, Screen (standard header), MenuCard, ThemeProvider
    ui/                reusable primitives: Card, Chip, Toggle, Segmented, RouteTabs, buttons, StatTile, Icon
    energy/ water/ alarms/ schedule/ history/    feature components (one folder per module)
    charts/            EChart wrapper + chart option builders
  lib/                 types.ts (domain model), mock.ts (sample data), dates.ts, desktop.d.ts (Electron bridge types)
public/                equipment/ (water SVGs), alarms/ (alarm SVGs)
docs/                  ARCHITECTURE.md, DESIGN-SYSTEM.md, INTEGRATION-GUIDE.md
```

Read `docs/ARCHITECTURE.md` first.
