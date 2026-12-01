# NJ Construction Automation System

> **On-premises building management and supervisory monitoring application**  
> Windows desktop software for NJ Consultants · DIMO-branded operator interface

## 1. Project overview

The NJ Construction Automation System is a desktop-based Human-Machine Interface (HMI) for monitoring the building's electricity, water systems, equipment states, alarms, historical measurements and maintenance schedules. It modernizes the existing building management experience while preserving the familiar operational terminology and navigation.

The application is designed for the organization's local environment. It does not depend on cloud hosting, cloud authentication or a cloud database during normal operation. GitHub is used for development and source control only.

## 2. Final architecture

The selected architecture is a **three-tier client–server architecture**, deployed on premises as a Windows desktop application. The presentation layer follows a component-based frontend architecture; the Python backend follows a layered modular monolith. The industrial integration adapter forms a boundary between the application and the existing building automation infrastructure.

```mermaid
flowchart TD
    OP["Operator / Engineer"]
    subgraph WIN["On-premises Windows computer"]
        subgraph PRESENT["Tier 1 — Presentation layer"]
            EL["Electron<br/>Desktop shell — main process"]
            PRE["Preload / restricted IPC bridge"]
            FE["Chromium renderer<br/>Next.js + React + TypeScript"]
            VIEW["Tailwind CSS · Motion · SVG<br/>ECharts · Lucide"]
            EL <-->|Desktop operations| PRE
            PRE <--> FE
            FE --> VIEW
        end
        subgraph APP["Tier 2 — Application layer"]
            API["Python + FastAPI<br/>REST endpoints and WebSocket updates"]
            SVC["Modular application services<br/>Energy · Water · Alarms · History · Schedules"]
            DAQ["Data acquisition and validation"]
            REP["InfluxDB repository / data access"]
            AD["Industrial communication adapter"]
            API <--> SVC
            SVC <--> REP
            DAQ --> SVC
            DAQ --> REP
            DAQ <--> AD
        end
        subgraph STORAGE["Tier 3 — Data persistence"]
            DB[("Local InfluxDB<br/>Sole database")]
        end
        FE <-->|Local REST API + WebSocket| API
        REP <--> DB
    end
    OP --> EL
    AD <-->|Approved interface — protocol TBD| BAS["Existing building automation software / controllers"]
    BAS <--> FIELD["Electricity meters · water meters · tanks<br/>pump · valve · temperature sensors<br/>lighting and shades where confirmed"]
```

### Architecture principles

- **Separation of concerns:** the frontend renders information; backend services handle application logic, acquisition and persistence.
- **Local services:** the Python backend and InfluxDB are intended to remain available independently of the Electron window, so closing the UI need not interrupt recorded telemetry.
- **Single database:** InfluxDB is the only database; no SQLite, MySQL, PostgreSQL or separate cloud database.
- **Industrial control boundary:** existing controllers retain responsibility for equipment control and physical safety interlocks. The application's supplied data and controls must reflect confirmed equipment feedback.
- **Offline operation:** local network connectivity to the building system is required for live measurements; an external internet connection is not required for normal operation.
- **Simulation-first development:** sample data is visibly identified until actual integration is approved and verified.

## 3. Technology stack and selection rationale

### Presentation layer

| Technology | Classification | Responsibility and reason for selection |
|---|---|---|
| Electron | Desktop application framework | Hosts the frontend in a native Windows application window; provides desktop lifecycle and packaging support. |
| Chromium | Embedded rendering engine | Renders the React interface, styles, charts and animations consistently without depending on the installed browser. |
| Node.js | JavaScript runtime | Supports Electron's main process, desktop integration and the frontend development/build tools. |
| Next.js | React-based application framework | Provides structured routing, shared layouts and an optimized frontend build. Prefer a static export when supported by the chosen features. |
| React | Component-based UI library | Provides reusable equipment, meter, status, navigation and form components. |
| TypeScript | Statically typed programming language | Improves maintainability through typed data contracts, component props and compile-time checks. |
| Tailwind CSS | Utility-first styling framework | Enables a cohesive desktop design system, consistent spacing, typography and responsive layouts. |
| Motion (Framer Motion) | Animation library | Provides smooth navigation transitions and measured-state-driven equipment animations. |
| SVG | Scalable vector graphics | Represents tanks, pumps, valves, meters and other industrial mimic graphics without loss of clarity. |
| Apache ECharts | Data visualization library | Renders real-time and historical trends, energy comparison charts and measured values. |
| Lucide | Icon library | Supplies consistent navigation, status and general application icons. |

Electron is the desktop runtime—not the visual interface framework. Next.js structures the application, React renders its components, and TypeScript implements the frontend logic. Chromium displays that frontend inside Electron's window.

### Application layer

| Technology | Classification | Responsibility and reason for selection |
|---|---|---|
| Python | Backend programming language | Implements data processing, industrial integration, application logic and database operations. |
| FastAPI | API framework | Exposes typed HTTP endpoints and real-time communication for the desktop frontend. |
| REST API | API architectural style | Handles request-response operations such as reading history, loading application settings and retrieving equipment information. |
| WebSocket | Persistent communication protocol | Streams telemetry, equipment statuses and alarm events to the frontend as updates become available. |
| Industrial communication adapter | Integration pattern | Isolates the existing building-system interface from domain and presentation logic. |

### Persistence layer

| Technology | Classification | Responsibility and reason for selection |
|---|---|---|
| InfluxDB | Time-series database | Sole local database for timestamped equipment telemetry, historical trends and operational events. Appropriate representations for schedules and other non-telemetry data will be validated against the selected edition. |

InfluxDB edition/version, retention duration and query strategy must be confirmed before production deployment. Data access is mediated by the Python backend; the frontend does not receive database credentials.

### Development and delivery

| Technology | Responsibility |
|---|---|
| Figma | Editable wireframes, user interface design, reusable components and review prototypes. |
| Git | Distributed source version control. |
| GitHub | Private repository, issue tracking, milestones and collaboration. |
| VS Code | Development workspace. |
| ESLint / Prettier | Frontend code quality and consistent formatting. |
| Ruff / pytest | Python linting, formatting and testing. |
| Electron Forge | Selected desktop packaging approach for the Electron application. |
| PyInstaller | Planned Python-backend packaging approach; compatibility must be validated on the target Windows computer. |

## 4. User interface and information architecture

The operator interface is a modern desktop HMI, not a public website. It preserves the six primary functions shown in the existing NJ Consultants system.

```mermaid
flowchart TD
    H["Home — Main menu"]
    H --> E["Energy"]
    H --> W["Water"]
    H --> L["Lights & Shades"]
    H --> A["Alarms"]
    H --> S["Schedule"]
    H --> R["History"]
    E --> E1["CEB · GEN · AC · Solar · Car Charger"]
    W --> W1["Overhead tank · sump · pump · valve · meter"]
    A --> A1["Active alarms"]
    A --> A2["Alarm log history"]
    S --> S1["Building maintenance"]
    S --> S2["Vehicle maintenance"]
    R --> R1["Select equipment and measurement"]
    R1 --> R2["Historical trend graph"]
    H -.-> AB["About"]
```

### Home / Main menu

The landing page is intentionally simple. It includes:

- NJ Consultants / NJ Automation heading, original DIMO logo and local application branding.
- Building reference photograph as a subtle backdrop at **20% opacity**.
- Six prominent navigation modules: **Energy**, **Water**, **Lights & Shades**, **Alarms**, **Schedule**, **History**.
- A compact live-status summary covering critical readings and equipment states.
- A small About section and a local connection/status bar.
- No large historical charts, detailed meter panels or maintenance tables on the home page.

The visual design uses clear labels, generous spacing, readable typography, rounded components and intuitive navigation. Final colors and styling remain separate from the approved functional wireframe.

### Persistent live-status summary

| Category | Displayed information |
|---|---|
| Electricity | CEB energy consumption, voltage, current and power; generator, AC, solar and car charger energy readings. |
| Water meter | Main water consumption. |
| Temperature | Server room temperature. |
| Water equipment | Water pump running/stopped status; garden valve open/closed status. |
| System | Connection state, measurement availability and last successful update; simulation state when applicable. |

Unavailable, stale or unconfirmed measurements must be visibly distinct from confirmed normal readings. A disconnected device must never be displayed as safe solely because a value is missing.

### 01 — Energy

The Energy screen shows five electrical meters: **CEB (grid), GEN (generator), AC, Solar and Car Charger**. Each meter displays the applicable voltage, current, frequency, power factor, active power, apparent power and accumulated energy.

The screen also provides Today, Yesterday and This Month energy summaries, including each meter's measured consumption or generation and total consumption where defined. Consumption and generation are labeled separately; totals and percentages must follow the commissioned meter definitions rather than assume all meters are independent loads.

### 02 — Water

The Water screen represents the existing water equipment with clear industrial mimic graphics and confirmed equipment states.

| Equipment | Information |
|---|---|
| Overhead water tank | Measured water level (m), level indication and tank status. |
| Water sump | Water-level status and low-level condition. |
| Water pump | Running/stopped feedback, pump trip alarm and schedule information. |
| Garden valve | Open/closed feedback and schedule information. |
| Main water meter | Cumulative consumption, today, yesterday and this month (L). |

Pump and valve command controls, if approved, remain subject to the existing control-system interlocks and independently verified equipment feedback. Schedule and equipment control functionality must not be represented as commissioned until authorized testing is complete.

### 03 — Lights & Shades

Lights & Shades is a confirmed primary menu item in the existing system. The detailed equipment inventory, room or circuit layout, available states and supported commands are not supplied in the reference photographs. Its page is therefore reserved in the design until the actual interface and requirements are confirmed.

### 04 — Alarms

The existing monitored alarm conditions are:

- Water sump low-level alarm.
- Overhead tank low-level alarm.
- Water pump trip alarm.
- Solar failure alarm.
- Server room temperature alarm.

The alarm page distinguishes Normal, Alarm and unavailable conditions, includes high/low server room temperature setpoint information, and provides access to the alarm log history. The existing SMS alert test function is recorded as an integration requirement; the available notification interface and its behavior must be confirmed before implementation.

### 05 — Schedule

The Schedule page combines building maintenance and vehicle maintenance, preserving the existing operator workflow.

**Building maintenance:** Lift, Generator, AC, Filter and Panel maintenance schedules.

**Vehicle maintenance:** individual registered vehicles, each with Revenue License, Vehicle Insurance and Tax renewal schedules.

The UI shows schedule information and configurable recurrence/reminder states where the underlying system supports them. Actual dates and vehicle records are configuration data, not hardcoded project examples.

### 06 — History

The History screen acts as a directory of historical measurements and trends.

- Water tanks: sump and overhead tank.
- Water equipment: pump and garden valve.
- Main water meter.
- Server room temperature.
- Energy: CEB, GEN, AC, Solar and Car Charger.
- Electrical measurements: consumption/generation, voltage and current where available.
- Total daily energy consumption.

Operators select a measurement to open its trend graph, select a period and inspect timestamped readings. Apache ECharts displays the results retrieved from InfluxDB via FastAPI.

### Design and interaction reference

[Editable NJ Automation Figma wireframes](https://www.figma.com/design/3hAniJf98xJmIh6rbxSOwv/Untitled?node-id=13-342)

The Figma design is the visual planning reference. The legacy interface photographs establish functionality and familiar terminology; the new application uses its own visual design and editable components. Values displayed in design prototypes are samples and are not live telemetry.

## 5. Application data flow

```mermaid
sequenceDiagram
    participant BAS as Existing automation system
    participant PY as Python acquisition service
    participant DB as InfluxDB
    participant API as FastAPI
    participant UI as Electron / Next.js
    BAS->>PY: Authorized telemetry
    PY->>PY: Validate, normalize and timestamp
    PY->>DB: Persist time-series measurements
    PY->>API: Publish validated update
    API-->>UI: WebSocket telemetry event
    UI->>API: REST request for historical trend
    API->>DB: Query approved measurements
    DB-->>API: Time-series results
    API-->>UI: Structured historical data
    UI->>UI: Render charts and equipment feedback
```

A telemetry record contains an equipment identifier, a timestamp, measurement values, units and data-quality information. The data model will be finalized with the selected InfluxDB version and actual equipment point list.

## 6. Repository organization

The intended monorepo organization separates frontend, backend, database and industrial integration concerns:

```text
NJ Project/
├── Code/
│   ├── UI/          # Electron, Next.js, React, TypeScript
│   ├── Backend/     # Python, FastAPI, application services
│   ├── Database/    # InfluxDB configuration and data model
│   └── PLC/         # Approved industrial integration adapters
├── docs/            # Technical documentation
├── .github/         # Repository automation
├── .vscode/         # Shared development settings
├── .gitignore
├── .env.example     # Non-secret configuration template
└── README.md
```

Configuration credentials, database tokens, generated dependencies, local database files and customer operational data must not be committed. Private reference material should be kept outside tracked files unless explicitly approved.

## 7. Deployment

The intended deliverable is a Windows installation package that installs the Electron desktop client, packaged Python backend and compatible local InfluxDB distribution. Backend and database service startup, local storage, backups, recovery and offline installation must be verified on the target environment before delivery.

The application must continue to represent equipment state accurately during communication loss, database unavailability, UI closure and restarts. Deployment does not replace the existing industrial control and safety logic.

## 8. Confirmed boundaries

The technology stack, on-premises deployment model, sole database and six primary navigation modules are the agreed design decisions. The following items are not yet confirmed and must be validated rather than invented:

- Existing automation software and controller interface or industrial protocol.
- Actual point list, communication settings and equipment capabilities.
- Detailed Lights & Shades functionality.
- SMS notification implementation and schedule persistence requirements.
- InfluxDB edition, retention and query version.
- Target Windows hardware, service/installer configuration and commissioning permissions.

The repository documents the selected architecture and interface requirements; implementation and live commissioning status must be verified separately.
