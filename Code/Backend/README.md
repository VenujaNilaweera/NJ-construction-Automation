# NJ Automation backend

Python (FastAPI) service that gives the desktop app its live plant values.

```
PLC --(MQTT, every 5 s)--> AWS IoT shadow --(read every 5 s)--> Backend --(HTTP)--> Desktop app
```

A command goes the other way through the same shadow: the app writes `desired`, AWS passes it to the PLC, the PLC switches
the output and reports it. The screens change only when the PLC has reported the new state.

It shows current values only. History (today, yesterday, month) comes with the MySQL database.

## Run

The desktop shortcut starts it. To run it by hand:

```powershell
cd Backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

Try the endpoints at http://localhost:8000/docs. Run the tests with `.venv\Scripts\python -m pytest`.

## Folders

```
app/
  main.py              start-up
  config.py            developer configuration (.env)
  sources/             where the plant values come from
    base.py              the contract every source follows
    aws_shadow.py        AWS IoT device shadow
    aws_sign_in.py       AWS sign-in: certificate or access key
    plc.py               S7-1200 directly over the site network
    tags.py              PLC addresses for the direct connection
    simulator.py         test values, no hardware
  domain/              calculations
    meters.py            the five meters and their registers
    electrical.py        kVA, kW, kvar, kWh
    levels.py            tank and sump levels
  services/            application logic
    plant.py             reads the source in the background, sends commands
    live_state.py        the latest values
    settings_store.py    saved settings and AWS keys
    recorder.py          saves readings and the log to MySQL
  db/                  MySQL
    database.py          the connection (password in Windows Credential Manager)
    records.py           the SQL for saving
  api/                 what the desktop app calls
    routes/              one file per screen
    schemas.py           request and reply shapes (same as UI/src/lib/types.ts)
tests/
```

## Settings

Edited on the app's Settings screen.

| What | Saved in |
|---|---|
| Data source, AWS address, certificate folder | `%LOCALAPPDATA%\NJ Automation\settings.json` |
| AWS access keys | Windows Credential Manager, entry `NJ Automation` |

Two ways to sign in to AWS: the thing's certificate (AWS IoT policy) or an access key (IAM policy). Either needs only
`iot:GetThingShadow` on the thing. The access keys are never written to a file, logged or sent back to the app; the
certificate's private key stays in its folder, which git ignores.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/energy/meters` | five meters, formatted |
| GET | `/api/energy/meters/raw` | five meters as numbers |
| GET | `/api/water/state` | pump, valve, tank, sump, water meter |
| POST | `/api/water/pump`, `/api/water/valve` | commands |
| GET | `/api/lights` | indoor and outdoor lights |
| POST | `/api/lights/{indoor or outdoor}` | command |
| GET | `/api/alarms` | alarm states |
| GET, PUT | `/api/settings` | read, save and apply |
| POST | `/api/settings/test` | try the AWS connection without saving |
| DELETE | `/api/settings/keys` | remove the AWS keys from this PC |
| GET | `/api/system/status` | source, cloud and PLC connection, data age |
| GET | `/api/system/health` | backend is running |
| POST | `/api/system/simulation/pump-trip` | simulation only |

## Not done yet

- Tank and sump levels use a temporary scale (raw 875 = full) until the sensor range is known. See `app/domain/levels.py`.
- The car charger uses the CEB registers until it has its own.
- kWh counts from 0 each time the backend starts.
