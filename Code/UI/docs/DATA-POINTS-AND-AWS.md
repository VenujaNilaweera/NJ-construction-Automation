# Data points and AWS design

What data this UI needs, where each value comes from, how it is converted, and the AWS parts needed to run it.
Written from the screens as they are today (`src/lib/types.ts` is the contract). Items marked **(verify)** are
assumptions about hardware or AWS limits that should be checked before building.

## 0. Assumptions this document makes

1. **PLC:** Siemens LOGO! 8.4 (230RCE) already connects to AWS IoT Core as thing `LOGO1` (classic shadow, region
   ap-southeast-2), per the LOGO!-to-AWS project handoff. LOGO! writes its values to the shadow through its
   *Cloud data transfer table* (name, range I/Q/M/V/AI/AQ, address, on change, period, writable).
2. **Electricity meters** (CEB, generator, AC, solar, car charger) are Modbus meters. LOGO! is not a good Modbus
   poller for five meters, so a small **edge collector** on site (Python, i.e. the `Backend` folder) reads them
   through the RS485-to-TCP gateway, converts the values and publishes them to IoT Core. **(verify)**
3. **UI** is the Electron app. It never talks to the PLC or the databases directly, only to AWS (REST + live MQTT).
4. The earlier architecture note said "fully on-premises". Moving to AWS changes one thing that must be decided
   (section 9): what the operator sees when the internet is down.

## 0b. Which option (A, B or C)

The same 57 data points exist in every option. What changes is where they are saved and what runs on AWS. Monthly AWS cost (approximate, prices are assumptions): **A about $0.23**, **B about $7.84**, **C about $36.45** (InfluxDB on EC2) or **C2 about $206.45** (managed InfluxDB). See the Excel `Compare options` and `Data Placement` sheets.

| | A. Shadow only, database on site | B. Full AWS, one database (DynamoDB) | C. Full AWS, two databases (DynamoDB + InfluxDB on EC2) | C2. Full AWS, DynamoDB + managed InfluxDB |
|---|---|---|---|---|
| What it is | The LOGO! PLC keeps its cloud shadow in AWS. Everything else (backend, database, UI) runs on the site PC. | Everything in the cloud. One database holds readings, alarms, settings and maintenance. The site only needs the edge collector. | Everything in the cloud. DynamoDB for state, alarms, commands, settings, maintenance. A separate time-series database for readings. | Same as C, but the time-series database is the managed AWS service instead of a server you run. |
| What runs on AWS | IoT Core shadow only (1 thing, 1 policy). | IoT Core, 12 Lambda functions, API, DynamoDB (7 tables), Cognito, S3, schedules. | Same as B, with DynamoDB (5 tables) plus an InfluxDB server on EC2. | Same as B, with DynamoDB (5 tables) plus managed Timestream for InfluxDB. |
| What runs on site | Python backend (FastAPI), InfluxDB, the UI, and the meter and PLC polling over the LAN. | Edge collector (reads the meters), the PLC, and the UI. | Edge collector, the PLC, and the UI. | Edge collector, the PLC, and the UI. |
| Where readings history is saved | InfluxDB on the site PC. | DynamoDB: raw items kept 90 days plus hourly and daily totals. | InfluxDB on an EC2 server. | Managed InfluxDB (Timestream for InfluxDB). |
| Where alarms, settings, maintenance are saved | The same local database on the site PC. | DynamoDB. | DynamoDB. | DynamoDB. |
| Number of databases | 1 (InfluxDB, on the site PC) | 1 (DynamoDB) | 2 (DynamoDB + InfluxDB) | 2 (DynamoDB + managed InfluxDB) |
| Remote access to the UI | No (only the PLC shadow can be seen from outside) | Yes | Yes | Yes |
| If the internet is down | Everything keeps working | The UI sees nothing (the PLC still runs the plant) | The UI sees nothing (the PLC still runs the plant) | The UI sees nothing (the PLC still runs the plant) |
| Fits the current rule: FastAPI + InfluxDB only | Yes | No (the rule would change) | Partly | Partly |
| Upkeep | Back up and update the site PC | Almost none; the edge collector on site | Plus patching the InfluxDB server | Plus the managed service (AWS patches it) |
| Best when | Everyone is on site and you want the cheapest, simplest, offline-safe setup | You need remote access and want it cheap and simple in the cloud | You need long-range analytics or free-form time-series queries | Same as C and you do not want to run a server |

- Everyone on site, no remote operators: choose A. It matches your rule (FastAPI + InfluxDB), works with the internet down, and costs about 20 cents a month on AWS. The shadow gives you remote viewing of the PLC and a backup of its state.
- You need to see and control the plant away from site: choose B. One database, almost no upkeep, about USD 8 a month.
- Choose C only if you really need long-range analytics. It adds a second database and USD 30 (EC2) to USD 200 (managed) a month.
- Options can be combined later: start with A, add B when remote access is needed. Nothing in the UI changes, only where the data comes from.

The rest of this document (sections 4 to 8) describes the full AWS options B and C. Option A needs only the PLC shadow.

## 1. Data point inventory

Direction: **R** = reading/telemetry (device to cloud), **S** = state feedback (device to cloud),
**C** = command (cloud to device), **P** = setting/config (stored in cloud, applied by device or scheduler),
**D** = derived (computed in the cloud, never measured).

### 1.1 Electricity (5 meters x 7 readings = 35 points)

| ID pattern | Meaning | Unit | Source | Used by |
|---|---|---|---|---|
| `{m}.kw` | Active power (negative = exporting) | kW | meter register | Energy cards, rail, trends |
| `{m}.v` | Voltage | V | meter register | Energy cards, rail, trends |
| `{m}.a` | Current | A | meter register | Energy cards, rail, trends |
| `{m}.hz` | Frequency | Hz | meter register | Energy cards |
| `{m}.pf` | Power factor | % | meter register | Energy cards |
| `{m}.kva` | Apparent power | kVA | meter register (CEB, generator only) | Energy cards |
| `{m}.kwh` | Cumulative energy | kWh | meter register (counter) | Totals, history |

`{m}` = `ceb`, `gen`, `ac`, `solar`, `car`. Optional later: per-phase V and A (L1, L2, L3) = 30 more points.

Derived (D): kWh today / yesterday / month per meter; hourly and daily kWh; **building = CEB - AC - car charger**;
share of supply %; busiest hour/day; compared-with-previous-period %; running total.

### 1.2 Water (8 field points, 2 commands, 2 settings)

| ID | Meaning | Dir | Type | Unit | Source (suggested) |
|---|---|---|---|---|---|
| `tank.level` | Overhead tank level (capacity 1.2 m) | R | analog | m | AI (0-10 V or 4-20 mA) **(verify: 230RCE has no analog inputs, needs AM2 or a 12/24 V LOGO!)** |
| `sump.high` | Sump high level | S | bool | | DI float switch |
| `sump.low` | Sump low level | S | bool | | DI float switch |
| `wmeter.total` | Main water meter cumulative | R | counter | L | pulse input or meter register |
| `pump.run` | Pump running (contactor auxiliary contact) | S | bool | | DI |
| `pump.trip` | Motor trip (contactor / overload input) | S | bool | | DI |
| `pump.cmd` | Pump start/stop request | C | bool | | DO |
| `valve.open` | Garden valve open (limit switch) | S | bool | | DI |
| `valve.closed` | Garden valve closed (limit switch, optional) | S | bool | | DI |
| `valve.cmd` | Valve open/close request | C | bool | | DO |
| `pump.schedule.enabled` | Pump schedule on/off | P | bool | | cloud setting |
| `valve.schedule.enabled` | Valve schedule on/off | P | bool | | cloud setting |

Derived: water used today / yesterday / month (from `wmeter.total`), flow L/min, tank low alarm, sump alarm,
pump run minutes per hour/day, number of starts, duty %.

### 1.3 Temperature and solar

| ID | Meaning | Dir | Unit | Source |
|---|---|---|---|---|
| `server.temp` | Server room temperature | R | degC | AI sensor |
| `server.temp.high` / `.low` | Alarm setpoints (27.0 / 25.0 sample) | P | degC | cloud setting |
| `solar.v` | Inverter voltage (already counted in 1.1) | R | V | meter |

Solar failure is **derived** from inverter voltage (no separate failure input).

### 1.4 Lights and shades

| ID | Meaning | Dir | Source |
|---|---|---|---|
| `light.indoor.fb`, `light.outdoor.fb` | Confirmed on/off | S | DI (contactor aux) |
| `light.indoor.cmd`, `light.outdoor.cmd` | On/off request | C | DO |
| `light.outdoor.auto` | Dusk to dawn enabled | P | cloud setting |
| `light.outdoor.on_at`, `.off_at` | Turn on / off times (HH:MM) | P | cloud setting |
| `shade.{1..5}.pos` | Confirmed position 0-100 % (future) | S | to be defined |
| `shade.{1..5}.cmd` | Open / stop / close (future) | C | to be defined |

Individual lamps and shades are not designed yet, so these are placeholders for the two lighting groups.

### 1.5 Alarms and acknowledgements

Five alarms, all driven by the equipment feed (no manual reset):

| Alarm ID | Raised when | Clears when |
|---|---|---|
| `sump_low` | sump low input active (debounced) | input inactive |
| `tank_low` | tank level below low limit | above limit + hysteresis |
| `pump_trip` | motor contactor/overload input = tripped | input healthy |
| `solar_failure` | inverter voltage lost | voltage back |
| `temp_high` | server temperature above high setpoint (or outside band) | back inside band |

Each alarm record: `id, state(active), raisedAt, clearedAt, ackedAt, ackedBy, value at raise`.
Log entry: `id, alarmId, name, state(Alarm|Normal), time`.

### 1.6 Maintenance schedule

`id, equipment(lift|gen|ac|filter|panel), title, place, date, start, end, repeat(none|every 2 weeks|monthly|every 3 months...), reminder, notes, overdue(derived), done, doneAt, doneBy`.

### 1.7 Connectivity (for the strip)

`pc -> cloud latency (ms)`, `cloud -> PLC status`, `last seen` per thing (from IoT presence events), `edge collector status`.

### 1.8 Count

| Group | Points |
|---|---|
| Meter readings | 35 |
| Water, temperature, lights (readings and state) | 8 + 1 + 2 = 11 |
| Commands | 4 (+15 when shades are added) |
| Settings | 7 |
| Alarms (derived) | 5 |
| **Field and setting points now** | **57** (35 + 11 + 4 + 7) |

**PLC capacity check (verify):** 8 digital inputs (sump x2, pump x2, valve x2, lights x2), 4 outputs (pump, valve, 2 lights)
and 2 analog inputs fit one LOGO! only with expansion modules. A base LOGO! 230RCE has 8 DI and 4 relay outputs and no analog inputs.

### 1.9 Triggers (what causes a message)

Three kinds of trigger, and they are not the same thing:

| Trigger | Professional term | Used for | Example |
|---|---|---|---|
| Time | **Periodic (cyclic) telemetry**, sampled every 1 minute | analog readings and counters | kW, V, A, kWh, tank level, temperature, water meter |
| Change | **Change of state (COS) / report by exception** | on/off feedback and alarms | pump running, motor trip, valve open, light on |
| Operator | **Command** | requests to the equipment | pump on, valve open, light off |

A **reading** is a measured value; an **event** is something that happened (a state changed, an alarm was raised, a command was
issued or confirmed). Events carry their own time stamp. Every state also sends a 1-minute heartbeat, so a missed message is noticed.
With one reading a minute, a short event (a pump running for 20 s) would be missed by the readings, which is why on/off states
are event-driven and never only sampled.

## 2. Conversions (raw value to what the UI shows)

| Conversion | Rule |
|---|---|
| Analog to engineering unit | `value = (raw - rawMin) / (rawMax - rawMin) * (engMax - engMin) + engMin`, then clamp. Tank 0-10 V to 0-1.2 m, temperature to degC. Keep the scale in settings, not in code. |
| Meter register scaling | Apply the meter's scale factor (for example register x 0.1) and sign. Solar and generator export = negative kW. |
| Cumulative counters | Store the raw counter. Daily energy = counter at 00:00 local minus the previous 00:00. Handle rollover (32-bit) and meter replacement (reset to 0). |
| Day boundaries | Store UTC. Cut "today / yesterday / month" at **local midnight, Asia/Colombo (UTC+5:30)**. |
| Pulses to litres | `litres = pulses x litres_per_pulse`. Flow = delta litres / delta minutes. |
| Level label | `High / Normal / Low` from thresholds with hysteresis (no flicker around a limit). |
| State to time | Run minutes per hour from on/off transitions. Starts = rising edges. |
| Alarm debounce | Raise after the condition holds N seconds, clear after M seconds healthy. Defaults: 5 s raise, 10 s clear. |
| Stale data | If no update for 3 intervals, mark the value **no data** (the chart shows a gap, never zero). |
| Building load | `building = ceb - ac - car` (floor at 0). |
| Comparison | Week/month pairs align by day. Compare **full days only**; today's bar is partial. |
| Units shown | kWh vs kW stay separate. Percent values keep one decimal. |

Where it runs: the edge collector converts meter values and the LOGO! shadow is converted in the ingest Lambda,
so everything stored is already in engineering units. Raw values are kept for 30 days for audits.

## 3. Acknowledgement and confirmation model

Three different "acks". They must not be mixed up:

1. **Alarm acknowledge (operator):** silences the toast and sound only. Stored as `ackedAt/ackedBy`. Never clears the alarm.
2. **Command confirmation (equipment):** every command goes `issued -> delivered -> confirmed | failed`.
   - `issued`: the API accepted it (interlocks passed).
   - `delivered`: written to the shadow `desired` (or published to the command topic).
   - `confirmed`: the matching **feedback** input changed (pump.run = on). The UI changes only now.
   - `failed`: no feedback within the timeout (pump 10 s, valve 30 s, lights 5 s). Raises "No response".
3. **Alarm clear (equipment):** comes only from the feed. There is no operator reset.

Interlock (enforced in the API **and** the PLC, never only on screen): no pump start while `pump.trip` is active.

## 4. AWS architecture

```
 LOGO! PLC ──(Cloud connect, shadow)──┐
                                       ├─> IoT Core ──rules──> Lambda ──> DynamoDB / Timestream for InfluxDB
 Meters ─ RS485/TCP gateway ─ Edge ───┘        │
 collector (Python, MQTT, buffered)            └─> MQTT topics ──(WebSocket, Cognito)──> UI (live)
 UI (Electron) ──HTTPS──> API Gateway ──> Lambda ──> DynamoDB / InfluxDB / S3 / IoT (commands)
```

Region: ap-southeast-2 (where `LOGO1` already lives). A closer region would lower latency for Sri Lanka, but the thing
would have to be registered again.

### 4.1 MQTT topics and shadow

| Topic | Direction | Content |
|---|---|---|
| `$aws/things/LOGO1/shadow/update` | PLC to cloud | `reported`: inputs, outputs, analogs |
| `$aws/things/LOGO1/shadow/update/delta` | cloud to PLC | `desired` changes (commands) |
| `nj/site1/meters/{m}` | edge to cloud | one JSON per meter per interval |
| `nj/site1/state` | cloud to UI | latest snapshot (retained-style: re-sent on change) |
| `nj/site1/alarms` | cloud to UI | alarm raised / cleared / acked events |
| `nj/site1/commands/{id}` | cloud to UI | command status changes |
| `$aws/events/presence/#` | IoT to cloud | connect / disconnect (connectivity strip) |

LOGO! shadow `reported` example (names come from the Cloud data transfer table):
`{"Sump_High":1,"Sump_Low":0,"Pump_Run":0,"Pump_Trip":1,"Valve_Open":0,"Light_In":1,"Light_Out":0,"Tank_AI":7.2,"Temp_AI":26.0}`

Rates: **every reading once per minute** (meters and the PLC analogs), states and commands on change plus a 1-minute heartbeat.
About 5 meter messages per minute = 7,200 per day plus about 2,000 PLC updates, which is small for IoT Core.

### 4.2 Resources and counts

| Resource | Count | What |
|---|---|---|
| IoT things | 2 | `LOGO1`, `edge-collector-1` |
| IoT policies | 3 | PLC, edge collector (publish own topics, subscribe to commands), UI client (subscribe/receive only) |
| IoT rules | 4 | shadow to ingest; meters to database; presence to connectivity; alarm events to notify |
| Lambda functions | 12 (lean) | section 4.3 |
| API Gateway | 1 HTTP API, 18 routes | section 4.4 |
| DynamoDB tables | 5 | section 5.1 |
| Time-series database | 1 | **Amazon Timestream for InfluxDB** (managed InfluxDB, keeps the project's InfluxDB rule). Timestream for LiveAnalytics is closed to new customers, to my knowledge **(verify)**. |
| S3 buckets | 2 | `reports`, `raw-archive` (optional) |
| Cognito | 1 user pool, 1 identity pool, 2 groups (`operator`, `admin`) | UI sign-in and MQTT credentials |
| EventBridge Scheduler | 3 | every minute (schedules and reminders), nightly (rollups), command timeout checks |
| SNS | 1 topic | alarm notifications (email/SMS), optional |
| Secrets Manager | 1 | database token |
| IAM roles | ~16 | one least-privilege role per Lambda (12) plus IoT rule role(s), scheduler role, Cognito role |
| IAM customer-managed policies | ~8 | table access grouped per table, IoT publish, S3 reports, Influx secret |
| CloudWatch | 12 log groups, ~6 alarms | device offline, Lambda errors, DLQ depth |

### 4.3 Lambda functions (12)

| # | Function | Trigger | Does |
|---|---|---|---|
| 1 | `ingest-shadow` | IoT rule (shadow documents) | convert LOGO! values, write latest state + time series, call alarm engine |
| 2 | `ingest-meters` | IoT rule (meter topic) | validate, de-duplicate, write time series (skip if the rule writes directly) |
| 3 | `alarm-engine` | called by 1 and 2, and a timer | debounce, raise/clear, write `alarms`, publish `nj/site1/alarms`, notify |
| 4 | `api-snapshot` | GET /snapshot | latest values for the rail, cards and alarm counts |
| 5 | `api-history` | GET /history | query series, compare with previous period, compute the stat tiles |
| 6 | `api-energy` | GET /energy/summary, /electricity/{range} | today/yesterday/month, by load, running total |
| 7 | `api-alarms` | GET /alarms, /alarms/log, POST /alarms/{id}/ack | list, log, acknowledge |
| 8 | `api-commands` | POST /commands, GET /commands/{id} | check interlocks and rights, write `desired`, record the command |
| 9 | `command-confirm` | shadow/feedback update + timeout schedule | mark confirmed or failed, publish status |
| 10 | `api-config` | GET/PUT /settings, /maintenance (CRUD) | setpoints, automation times, schedule enables, maintenance events |
| 11 | `scheduler-run` | every minute | run pump/valve/lights schedules, maintenance reminders |
| 12 | `report-generate` | POST /reports | build PDF/Excel/CSV into S3, return a link |

Rollups (hourly/daily kWh and litres) run as **InfluxDB tasks**, not Lambda. Connectivity can be a small 13th
function on the presence rule, or part of `ingest-shadow`. A "clean" split (one function per route) is about 18.

### 4.4 API routes (HTTP API)

`GET /snapshot` · `GET /history?source&metric&range&compare` · `GET /energy/summary` · `GET /electricity/{day|week|month}` ·
`GET /alarms` · `GET /alarms/log` · `POST /alarms/{id}/ack` · `POST /commands` · `GET /commands/{id}` ·
`GET|POST /maintenance` · `PUT|DELETE /maintenance/{id}` · `GET|PUT /settings` · `POST /reports` · `GET /reports/{id}` ·
`GET /connectivity`. All behind a Cognito JWT authorizer. `admin` group only: settings, setpoints, delete.

## 5. Databases

### 5.1 DynamoDB (5 tables, on-demand)

| Table | Key | Main attributes | Index |
|---|---|---|---|
| `nj-state` | PK `pointId` | value, unit, ts, quality | none (latest values only) |
| `nj-alarms` | PK `alarmId`, SK `raisedAt` | state, clearedAt, ackedAt, ackedBy, value | GSI `state` + `raisedAt` for the active list and log |
| `nj-commands` | PK `commandId` | target, requested, status, issuedBy, issuedAt, confirmedAt, failReason | GSI `target` + `issuedAt` |
| `nj-maintenance` | PK `eventId` | equipment, title, place, date, start, end, repeat, reminder, notes, done, doneAt | GSI `date` |
| `nj-settings` | PK `key` | value, updatedBy, updatedAt (setpoints, scaling, schedules, automation) | none |

Audit trail: DynamoDB Streams on `nj-commands`, `nj-alarms`, `nj-settings` into S3 (optional).

### 5.2 Timestream for InfluxDB (1 instance)

| Measurement | Tags | Fields |
|---|---|---|
| `meter` | `meter` | kw, v, a, hz, pf, kva, kwh |
| `water` | `point` | level_m, total_l |
| `state` | `point` | value (0/1): pump.run, pump.trip, valve.open, lights |
| `temp` | `point` | degc |
| `rollup_hourly`, `rollup_daily` | `source`, `metric` | sum, min, max, avg (from tasks) |

Retention (suggested): raw 90 days, hourly 2 years, daily without limit. One bucket per tier.

## 6. Security

- Cognito sign-in for the UI; two groups. Commands need `operator`; setpoints and deleting need `admin`.
- IoT policies are per client id and per topic (no wildcard publish). The UI client can only subscribe.
- The LOGO! registration IAM user `logo-register` (AWSIoTFullAccess) was only needed to register the thing: **delete its access key**
  (also in the handoff notes).
- All commands pass the API (interlocks, rights, audit). The UI never writes to the shadow directly.

## 7. How the UI maps onto this

| UI part | Gets data from |
|---|---|
| Live rail, meter cards, water cards, alarm counts | `GET /snapshot` once, then `nj/site1/state` live |
| Alarm toast, list, log, ack | `nj/site1/alarms` live, `GET /alarms`, `POST /alarms/{id}/ack` |
| Pump, valve, lights commands and "Turning on..." state | `POST /commands`, then `nj/site1/commands/{id}` (confirmed or failed) |
| History trends and Electricity use | `GET /history`, `GET /electricity/{range}` |
| Schedule page | `/maintenance` CRUD |
| Setpoints, automation, schedule switches | `/settings` |
| Connectivity strip | `GET /connectivity` plus presence events |
| Reports | `POST /reports` then a download link |

In code: `src/lib/alarmStore.ts` (`setAlarmActive`, `acknowledge`), `src/lib/useFeedback.ts` (confirmed state),
`src/lib/mock.ts` and `src/lib/mockHistory.ts` are the replace points. `src/lib/config.ts` has the `SIMULATION` switch.

## 8. Build order

1. Fix the point list and PLC capacity (section 1, expansion modules).
2. Edge collector (meters to IoT Core) and the LOGO! data transfer table (section 4.1).
3. IoT rules + `ingest-*` + InfluxDB + `nj-state`.
4. `alarm-engine` + `nj-alarms` + live topics. Replace `alarmStore` first (smallest, most visible).
5. Commands: `api-commands`, `command-confirm`, interlock, "No response". Replace `useFeedback`.
6. History and energy APIs. Replace `mockHistory`.
7. Maintenance, settings, schedules, reports.
8. Set `SIMULATION = false`.

## 9. Decisions to make before building

1. **Offline behaviour:** if the internet drops, the PLC still runs the plant, but the UI sees nothing. Options: show "No reply"
   (simplest), or keep a small local cache/edge API on site. This also decides whether local InfluxDB stays.
2. **Where the meters connect** (edge collector or the PLC) and how many Modbus meters/registers exist. **(verify)**
3. **PLC capacity:** expansion modules, analog inputs, and the LOGO! cloud table size and minimum period. **(verify in the LOGO! manual)**
4. **Who runs schedules and dusk-to-dawn:** the PLC (works offline, preferred) or the cloud (`scheduler-run`).
5. **Time-series store:** Timestream for InfluxDB vs InfluxDB on EC2 (cheaper, more upkeep).
6. **Users and roles:** how many operators, whether self-service password reset is needed.
7. **Notifications:** email/SMS for alarms (SNS), and to whom.
8. **Single site or several:** the topics above already carry `site1`, so more sites need no redesign.
