# Architecture and decisions (explainer for supervisor review)

## 1. What was built, in one paragraph
A themeable, component-based front-end for the building management system: seven screens (main menu,
energy, water, alarms, maintenance schedule, history trends, daily consumption) built from a small set of reusable
React components, driven by typed sample data. It is a *presentation layer only*: every number on screen
comes from `src/lib/mock.ts` and can be replaced with live data without touching the components.

## 2. How the technologies fit together (matches the project technology brief)
- **Electron** is the desktop shell (window, title-bar buttons, OS integration). It will load the *static export* of this app.
- **Chromium** (inside Electron) renders the UI, SVG equipment drawings and ECharts canvases.
- **Next.js + React + TypeScript** is the presentation layer. Next.js gives file-based routing (folder = route) and a
  static build. React gives components. TypeScript gives type-checked data shapes.
- **Static export** (`output: 'export'`) means production needs no Next.js server; Electron opens the files in `out/`.
  Rule that follows: do not use server-only Next.js features (API routes, server actions, runtime SSR).
- **Tailwind + CSS variables** style the app. **Apache ECharts** draws charts and receives data as props.
- **FastAPI / InfluxDB** are *not* in this repo. The UI talks to them later only through the data layer described in section 7.

## 3. Folder structure and why it is arranged this way
- `app/` — routes only. Each `page.tsx` composes components; it contains almost no markup of its own.
- `components/shell/` — things every screen shares (frame, header, rail, theme).
- `components/ui/` — generic, data-free building blocks (design-system level).
- `components/<module>/` — feature components that know the domain (a meter, a tank, a calendar).
- `components/charts/` — chart wrapper plus *option builders* (pure functions: data in, ECharts option out).
- `lib/` — types, sample data, helpers. No React here.
This is "feature folders on top of a UI kit": generic things low, domain things grouped by module, routes thin.

## 4. Reusability — the concrete examples
- `MeterCard` renders CEB, generator, AC, solar and EV charger from one component; only data differs.
- `Card`, `Chip`, `Toggle`, `Segmented`, `StatTile` are used on every screen.
- `Screen` gives every inner page the same back link, icon tile, title, "sample values" pill and optional Report button.
- `EChart` is the only place ECharts is initialised; all charts use it.

## 5. Theming (dark and light from one code path)
All colours live as CSS variables in `app/globals.css` under `[data-theme="dark"]` and `[data-theme="light"]`.
Components reference variables (`var(--cell)`, `var(--txt)` …), never hex values. `ThemeProvider` flips the
`data-theme` attribute and stores the choice; ECharts reads the same variables (`readPalette`) so charts re-theme too.
Result: one set of components, two themes, identical layout — no duplicated screens.

## 5b. Equipment colour coding (maintenance calendar)
Lift = blue, Generator = amber, AC = teal, Filter = violet, Panel = pink — defined once as `--c-lift …` and used for
calendar pills, filters, agenda bars and dialog dots, so one equipment always has one colour.

## 6. Interaction already working (client state only)
Theme toggle; pump/valve command and schedule toggles; alarm setpoint steppers; calendar month navigation, equipment filter,
day selection and agenda; create-maintenance dialog (date, equipment, task, time, repeat, reminder, notes, save/cancel);
history source selection and range/metric tabs; report format selector. None of these send data anywhere yet.

## 7. What is deliberately NOT done (and where to do it)
| Not done | Where it plugs in |
|---|---|
| Live readings | `lib/mock.ts` → replace with hooks in a new `lib/api/` (REST) and `lib/live/` (WebSocket) |
| Writing commands (pump on/off, setpoints) | Callbacks already exist (`onChange`, `onSave`); call FastAPI there |
| Persisting maintenance events | `MaintenanceDialog onSave` → POST; `maintenance` list → GET |
| Real history | `components/charts/options.ts` builders already take arrays; feed them from the history endpoint |
| Report generation (PDF/Excel/CSV) | `ReportButton` handlers; generate in the backend |
| Electron main/preload | `window.njDesktop` is typed in `lib/desktop.d.ts`; implement in the Electron package |
| Authentication, roles | Not in scope of the UI phase |

## 8. Honest limitations to mention
- Everything is sample data, labelled "Sample values · Not live" in every header.
- Alarm logic shown (e.g. Server Room *Alarm* at 26.0 °C between 25 and 27 °C setpoints) is a placeholder; the real
  rule must come from the controller/backend.
- Layout is designed for 1920×1080; it flexes, but smaller windows need a responsive pass.
- Lights & Shades and the full Alarm Logs page are not designed yet.
- Equipment timers (weekly on/off schedules for the pump and valve) were removed from the schedule screen; the
  Schedule links on the Water screen currently open the maintenance calendar.
- No automated tests yet (see integration guide for the suggested first ones).

## Lights & Shades (added)
- `components/lights/`: `LightTile` (+ `LightGroupCard`, kept for when individual lamps are added) and `LightsView`. Route: `app/lights/page.tsx`. One Lights card holds two entities, indoor lighting and outdoor lighting; the shades card is an empty placeholder.
- Sample data: `lightGroups` in `lib/mock.ts`; type `LightItem` in `lib/types.ts`.
- CSS prefix `lx-`; colours come from theme variables.
