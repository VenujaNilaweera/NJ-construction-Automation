"""
The Excel report.
  Summary report:  the totals, then every day (or hour) with its kWh for each meter, the total used and the water, with a Total row,
                   and the alarm, equipment and command logs.
  Detailed report: all of that, and also each hour of a week or month, every minute reading and every water reading.
"""
from __future__ import annotations

from datetime import datetime, timedelta

from app.db import audit, queries
from app.domain import history
from app.domain.xlsx import Bold, Sheet, workbook

METER_NAMES = {"ceb": "CEB", "gen": "Generator", "ac": "AC", "solar": "Solar", "car": "Car Charger"}
# what the report is about -> meters in it, and whether water is in it
SOURCES = {"all": (list(METER_NAMES), True), "total": (["ceb", "gen"], False), "ceb": (["ceb"], False),
           "gen": (["gen"], False), "acs": (["ac"], False), "solar": (["solar"], False), "car": (["car"], False), "wmeter": ([], True), "alarms": ([], False)}


def build(source: str, range_: str, now: datetime | None = None, detail: bool = False) -> bytes:
    now = now or datetime.now()
    meters, with_water = SOURCES[source]
    today = history.midnight(now)
    start = today - timedelta(history.DAYS.get(range_, 1) - 1)
    end = today + timedelta(1)
    bucket = "hour" if range_ == "today" else "day"
    key = "%Y-%m-%d %H" if bucket == "hour" else "%Y-%m-%d"

    energy = queries.energy(start, end, bucket)
    water = queries.water(start, end, bucket) if with_water else {}

    logs = [Sheet(title, ["Time", heading, "State", "Who"],
                  [[r["happened_at"], r["name"], r["state"], r.get("done_by")] for r in queries.events_between(kind, start, end)],
                  [20, 30, 12, 48]) for title, heading, kind in
            (("Alarms", "Alarm", "alarm"), ("Equipment", "What really switched", "equipment"))]
    logs.append(Sheet("Commands", ["Time", "Command", "By", "Authorized by", "Device"],
                      [[r["happened_at"], r["action"], r["who"], r["authorized_by"], r["device"]] for r in audit.between("command", start, end)],
                      [20, 40, 18, 18, 24]))
    if source == "alarms":
        return workbook(logs)

    summary = [["Period", history.period_text(range_, now)], ["Made on", now],
               ["Note", "Electricity is counted only while the app was running."]]
    for meter in meters:
        values = [kwh for (m, _), kwh in energy.items() if m == meter]
        summary.append([f"{METER_NAMES[meter]} (kWh)", round(sum(values), 2) if values else "no data"])
    if "ceb" in meters and "gen" in meters:
        values = [kwh for (m, _), kwh in energy.items() if m in ("ceb", "gen")]
        summary.append(["Total used, CEB + generator (kWh)", round(sum(values), 2) if values else "no data"])
    if with_water:
        used = queries.water_used(start, end)
        summary.append(["Water, also while the app was closed (L)", "no data" if used is None else round(used, 1)])

    def table(bucket_: str, key_: str, energy_: dict, water_: dict) -> tuple[list[str], list[list]]:
        """One row per hour or day: kWh of each meter, the total used (CEB + generator) and the water."""
        both = "ceb" in meters and "gen" in meters
        stamps = sorted({b for (m, b) in energy_ if m in meters} | set(water_))
        rows = []
        for b in stamps:
            at = datetime.strptime(b, key_)
            row: list = [at if bucket_ == "hour" else at.date()]
            row += [None if (v := energy_.get((m, b))) is None else round(v, 3) for m in meters]
            if both:
                used = [energy_[(m, b)] for m in ("ceb", "gen") if (m, b) in energy_]
                row.append(round(sum(used), 3) if used else None)
            if with_water:
                row.append(None if b not in water_ else round(water_[b], 1))
            rows.append(row)
        heads = ["Hour" if bucket_ == "hour" else "Day", *[f"{METER_NAMES[m]} kWh" for m in meters]]
        heads += ["Total used kWh (CEB + generator)"] if both else []
        heads += ["Water L"] if with_water else []
        return heads, rows

    heads, rows = table(bucket, key, energy, water)
    columns = len(heads)
    if rows:
        sums = [None] + [round(sum(r[i] for r in rows if r[i] is not None), 2) if any(r[i] is not None for r in rows) else None for i in range(1, columns)]
        summary += [[], Bold(["Each hour" if bucket == "hour" else "Each day"]), Bold(heads), *rows, Bold(["Total", *sums[1:]])]
    summary_widths = [42] + [20] * (columns - 1) if columns > 1 else [42, 52]
    sheets = [Sheet("Summary", ["Item", "Value"], summary, summary_widths)]
    if detail:
        if bucket == "day":  # a week or a month: also each hour
            hour_energy = queries.energy(start, end, "hour")
            hour_water = queries.water(start, end, "hour") if with_water else {}
            hour_heads, hour_rows = table("hour", "%Y-%m-%d %H", hour_energy, hour_water)
            sheets.append(Sheet("Per hour", hour_heads, hour_rows, [20] + [16] * (len(hour_heads) - 1)))
        if meters:
            minute_rows = [[r["taken_at"], METER_NAMES.get(r["meter"], r["meter"]), round(r["volts"], 1), round(r["amps"], 1),
                            round(r["hz"], 2), round(r["pf"], 2), round(r["kw"], 2)] for r in queries.minutes(meters, start, end)]
            sheets.append(Sheet("Minute readings", ["Time", "Meter", "Volts (V)", "Current (A)", "Frequency (Hz)", "Power factor", "Power (kW)"],
                                minute_rows, [20, 14, 12, 14, 16, 14, 14]))
        if with_water:
            water_rows = [[r["taken_at"], r["water_total_l"], None if r["tank_m"] is None else round(r["tank_m"], 2),
                           None if r["sump_pct"] is None else round(r["sump_pct"], 1), "On" if r["pump_on"] else "Off",
                           "Open" if r["valve_on"] else "Closed"] for r in queries.site(start, end)]
            sheets.append(Sheet("Water readings", ["Time", "Meter total (L)", "Tank (m)", "Sump (%)", "Pump", "Valve"], water_rows, [20, 18, 12, 12, 10, 10]))
    return workbook(sheets + logs)
