# NJ Automation — Building Management System · UI

Desktop HMI/SCADA front-end for the NJ Construction Automation System (DIMO internship project).
This repository contains **the user interface only**. It runs on sample data; no backend, database or
controller connection exists yet. See `docs/` for the full explanation.

## Stack

| Layer | Technology | Role |
|---|---|---|
| Desktop shell | Electron (`electron/main.js`, `electron/preload.js`) | Hosts the UI in a frameless Windows window |
| Framework | Next.js 16 (App Router) + React 19 + TypeScript | Pages, routing, components, type safety |
| Styling | Tailwind CSS + CSS variables | Dark/light themes from one set of design tokens |
| Charts | Apache ECharts | History and Daily consumption charts |
| Animation | Motion + View Transitions API | Screen entrance, dialog open, circular theme switch, hover feedback (`src/lib/motion.ts`) |
| Icons | lucide-react + custom SVG kits | UI icons; water-equipment and alarm illustrations |
| Backend (later) | Python FastAPI + InfluxDB | Live data, history, alarms, schedules |

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # static export to ./out (what Electron will load)
npm run typecheck
```

### Run as the desktop app (Electron)

```bash
npm run app            # build the UI, then open it in Electron (production mode, loads out/ via app://)
```

While developing, keep the dev server running and open Electron on top of it (hot reload works):

```bash
npm run dev            # terminal 1
npm run electron:dev   # terminal 2 — opens http://localhost:3000 inside Electron
```

The window is frameless; the title bar's minimise / maximise / close buttons go through `window.njDesktop`
(`electron/preload.js`). Drag the window by the empty part of the title bar.

## Screens (routes)

| Route | Screen |
|---|---|
| `/` | Main menu |
| `/energy/` | Electrical meters + consumption summaries |
| `/water/` | Tank, pump, valve, sump, water meter |
| `/alarms/` | Alarm list, server-room setpoints, alarm log |
| `/lights/` | Lights & Shades: one Lights card with two entities (indoor lighting, outdoor lighting); shades kept as an empty placeholder |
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
    energy/ water/ alarms/ lights/ schedule/ history/    feature components (one folder per module)
    charts/            EChart wrapper + chart option builders
  lib/                 types.ts (domain model), mock.ts (sample data), dates.ts, desktop.d.ts (Electron bridge types)
electron/              main.js (window, app:// protocol, window-control IPC), preload.js (njDesktop bridge)
public/                equipment/ (water SVGs), alarms/ (alarm SVGs)
docs/                  ARCHITECTURE.md, DESIGN-SYSTEM.md, INTEGRATION-GUIDE.md
```

Read `docs/ARCHITECTURE.md` first.
