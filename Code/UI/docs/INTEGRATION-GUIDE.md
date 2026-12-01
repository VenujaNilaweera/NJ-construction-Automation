# Integration guide — connecting this UI to the backend (next phase)

## Order of work
1. **Electron package**: main process creates a frameless `BrowserWindow`, loads `out/index.html` (or a custom `app://` protocol),
   preload exposes `window.njDesktop = { minimize, toggleMaximize, close }` through `contextBridge` with context isolation on.
   Note: Next static export uses absolute `/_next/...` paths; under `file://` set `assetPrefix`/use a custom protocol.
2. **API client** `src/lib/api/client.ts`: base URL from an env/config value (backend on localhost), typed fetch helpers returning the
   types in `src/lib/types.ts`.
3. **Replace mock data screen by screen**, in this order: Energy (simple REST) → Water → Alarms → Schedule → History.
4. **Live updates**: one WebSocket hook `useLive(topic)`; feed `LiveRail`, meter cards, tank/pump/valve states and alarm chips.
5. **Commands**: pump/valve toggles and setpoint steppers call FastAPI; show *commanded* vs *confirmed* state separately.
6. **Persistence**: maintenance events and alarm setpoints in InfluxDB (modelled without a second database, per the supervisor's requirement).
7. **Reports and CSV export**: backend endpoint returning a file; wire `ReportButton` / Export CSV.
8. **Tests**: Vitest for `lib/dates.ts` and option builders; Playwright for each route and the dialog.

## Suggested endpoint contract
```
GET  /api/energy/meters                 -> MeterReading[]
GET  /api/energy/periods                -> PeriodSummary[]
GET  /api/water/state                   -> WaterSnapshot
POST /api/water/pump   {on:boolean}     POST /api/water/valve {open:boolean}
GET  /api/alarms        GET /api/alarms/log        PUT /api/alarms/temperature {highC,lowC}
GET  /api/maintenance?from&to           POST /api/maintenance    PATCH /api/maintenance/{id}
GET  /api/history?source&metric&from&to&interval
WS   /ws/live                           -> rail values, meter/tank/pump/valve states, alarm events
```
Types in `src/lib/types.ts` are the contract; adapt the backend or add a mapper, never edit components to fit raw payloads.
