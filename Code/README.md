# NJ Construction Automation System

> On-premises Windows desktop application for building automation monitoring and supervisory visualization.

## Overview

NJ Construction Automation is a planned HMI/SCADA-style application for electricity, water, equipment status, alarms, historical trends and maintenance. It will use a three-tier client–server architecture with a component-based presentation layer and layered modular monolithic Python backend. InfluxDB is the sole database. Normal operation requires no cloud services or Internet access.

## System architecture

```mermaid
flowchart TD
    OP["Operator / Engineer"]
    subgraph WIN["On-premises Windows computer"]
        subgraph UI["Tier 1 — Desktop presentation"]
            E["Electron desktop shell"]
            CR["Chromium renderer"]
            N["Next.js + React + TypeScript"]
            V["Tailwind CSS • Motion • SVG • ECharts • Lucide"]
            E --> CR --> N --> V
            E <-->|Restricted IPC / preload| N
        end
        subgraph BE["Tier 2 — Python application layer"]
            API["FastAPI — REST & WebSocket endpoints"]
            S["Application services / business logic"]
            D["Data acquisition & validation"]
            R["InfluxDB repository"]
            A["Alarm & maintenance modules"]
            AD["Industrial integration adapter"]
            API --> S
            S --> R
            S --> A
            D --> R
            D --> A
            D --> AD
        end
        subgraph DATA["Tier 3 — Persistence"]
            DB[("Local InfluxDB — sole database")]
        end
        N <-->|Local REST / WebSocket| API
        R <--> DB
    end
    OP --> E
    AD <-->|Approved interface / protocol TBD| PLC["Existing automation software / PLC"]
    PLC <--> EQ["Pumps • valves • tanks • electricity & water meters • temperature sensors"]
```

The final installation is intended to contain the desktop client and required local services, with continuous data acquisition independent of the window where practical. The existing controllers retain physical control and safety interlocks. Actual hardware protocol, access and write permissions are not yet confirmed; begin with simulation and authorized read-only integration.

## Technology selection and responsibilities

### Presentation layer
- **Electron:** Desktop application framework; hosts the frontend in a Windows window and supplies desktop APIs and lifecycle management.
- **Chromium:** Embedded rendering engine for HTML, CSS, JavaScript, SVG and chart rendering.
- **Node.js:** Runtime for Electron's desktop process and development tooling.
- **Next.js:** React-based frontend framework for routing, shared layouts and production builds. Prefer static export where suitable; Python owns backend responsibilities.
- **React:** Component library for reusable meter, pump, tank, valve, alarm and navigation components.
- **TypeScript:** Typed programming language for frontend logic, data contracts and desktop scripts.
- **Tailwind CSS:** Utility-first styling framework for responsive layouts, design consistency and themes.
- **Motion:** Animation library for interface transitions and confirmed-state-driven equipment visualization.
- **SVG:** Scalable vector graphics for industrial mimic diagrams.
- **Apache ECharts:** Interactive charts for trends and historical consumption.
- **Lucide:** Consistent icon library.

### Application and persistence
- **Python:** Backend language for acquisition, validation, business logic and database operations.
- **FastAPI:** API framework connecting the desktop frontend to local services.
- **REST:** Request-response API style for settings, history and snapshots.
- **WebSocket:** Persistent real-time telemetry and alarm updates.
- **InfluxDB:** Sole time-series database for timestamped telemetry, equipment events and historical reporting. Edition, retention and non-telemetry persistence approach are to be confirmed.
- **Industrial adapter:** Separates supported vendor/protocol integration from domain logic; selects protocol only after confirming existing infrastructure.

### Packaging and development
- **Electron Forge:** Packages the desktop application and creates distributables.
- **PyInstaller:** Candidate tool for bundling Python runtime and dependencies.
- **Git + GitHub:** Source version control, issues and progress tracking; not runtime dependencies.

## Planned functionality

- Main dashboard and local status indicators.
- Electricity monitoring: CEB, generator, AC, solar and EV charger.
- Water management: overhead tank, sump, water meter, pump and garden valve.
- Active alarms, history and historical trends.
- Building maintenance: lift, generator, AC, filter and panel.
- Vehicle maintenance: insurance, revenue licenses and tax reminders.
- Device and application settings.
- Local connection health, data quality and stale/unavailable states.

## Planned repository structure

```text
Code/
  UI/            # Electron, Next.js, React and TypeScript
  Backend/       # Python and FastAPI
  Database/      # InfluxDB configuration and schema
  PLC/           # Approved industrial communication adapters
```

## Development plan (30 Nov – 13 Dec 2026)

- **Week 1 milestone – Frontend complete (6 Dec):** all essential screens demonstrated using clearly identified simulated data.
- **Week 2 milestone – Integrated MVP (13 Dec):** local API/database integration, testing, packaging and final demonstration.

| Target date | Priority | Work item |
|---|---|---|
| 2026-11-30 | P0 | Initialize desktop frontend and Git workflow (#1) |
| 2026-12-01 | P0 | Build design system and main dashboard (#2) |
| 2026-12-02 | P0 | Build electricity monitoring screen (#3) |
| 2026-12-03 | P0 | Build water management and equipment visualization (#5) |
| 2026-12-04 | P0 | Build alarm and historical trends screens (#4) |
| 2026-12-05 | P1 | Build maintenance and settings screens (#6) |
| 2026-12-06 | P0 | Frontend QA and milestone demonstration (#7) |
| 2026-12-07 | P0 | Initialize Python backend and local InfluxDB (#9) |
| 2026-12-08 | P0 | Define telemetry schema and acquisition service (#8) |
| 2026-12-09 | P0 | Implement REST API and WebSocket communication (#10) |
| 2026-12-10 | P0 | Integrate frontend with backend (#11) |
| 2026-12-11 | P0 | Assess and integrate existing automation interface (#12) |
| 2026-12-12 | P0 | System QA and Windows packaging (#13) |
| 2026-12-13 | P0 | Final MVP demonstration and delivery preparation (#14) |

Track work in the [NJ Automation — Two-Week Development Sprint Kanban board](https://github.com/users/VenujaNilaweera/projects/5) and check off subtasks under [GitHub Issues](https://github.com/VenujaNilaweera/NJ-construction-Automation/issues).

- [Week 1 — Frontend Complete](https://github.com/VenujaNilaweera/NJ-construction-Automation/milestone/1): 6 December 2026.
- [Week 2 — Integrated MVP](https://github.com/VenujaNilaweera/NJ-construction-Automation/milestone/2): 13 December 2026.

Use Backlog → Ready → In progress → In review → Done. Issue titles encode week (`W1`/`W2`), day (`D01`–`D14`) and priority (`P0` essential, `P1` important). Close an issue only when its checklist and acceptance criteria are satisfied.

## Git workflow

Planned branch structure: `main` (stable), `develop` (integration), `feature/frontend`, `feature/backend`, `feature/database`, and `feature/plc-integration`. Small changes should use focused branches and reviews before merging. Never commit credentials, database tokens, private site photos or operational data.

## Current status and delivery

Planning and issue tracking are established; implementation is not yet complete. A single Windows installer is the planned delivery format, subject to offline installation testing, InfluxDB deployment validation and applicable licensing. Live hardware commissioning and any enabled equipment commands require documented approval and qualified safety verification. Normal operation must remain cloud independent.
