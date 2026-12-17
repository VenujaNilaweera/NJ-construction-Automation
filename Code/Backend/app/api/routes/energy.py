"""Energy screen: the five electricity meters."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.deps import DbTotals, Plant
from app.api.format import NOT_AVAILABLE, fmt
from app.api.schemas import MeterNumbers, MeterReading
from app.domain.meters import METERS

router = APIRouter(prefix="/api/energy", tags=["energy"])


@router.get("/meters", response_model=list[MeterReading])
def list_meters(plant: Plant, totals: DbTotals) -> list[MeterReading]:
    """All meters, formatted for the meter cards (same shape as UI MeterReading). `kwh` is today's recorded energy."""
    periods = totals.energy() or []
    today = {row["kind"]: row["kwh"] for row in periods[0]["rows"]} if periods else {}
    out: list[MeterReading] = []
    for meter in METERS:
        live = plant.state.meters.get(meter.id)
        if live is None:  # nothing read yet
            out.append(MeterReading(id=meter.id, name=meter.name, kind=meter.kind,
                                    **{k: NOT_AVAILABLE for k in ("kw", "v", "a", "hz", "pf", "kva", "kwh")}))
            continue
        if not live.ok:  # old values must not look live
            out.append(MeterReading(id=meter.id, name=meter.name, kind=meter.kind, lost=True, kwh=today.get(meter.kind, NOT_AVAILABLE),
                                    **{k: NOT_AVAILABLE for k in ("kw", "v", "a", "hz", "pf", "kva")}))
            continue
        v = live.values
        out.append(MeterReading(
            id=meter.id, name=meter.name, kind=meter.kind,
            kw=fmt(v.power.kw),
            v=fmt(v.volts),
            a=fmt(v.amps),
            hz=fmt(v.hz),
            pf=fmt(v.power_factor),
            kva=fmt(v.power.kva) if meter.has_kva else NOT_AVAILABLE,
            kwh=today.get(meter.kind, NOT_AVAILABLE),
        ))
    return out


@router.get("/periods")
def periods(totals: DbTotals) -> list[dict]:
    """Today, yesterday and this month. Empty when the database cannot be read."""
    return totals.energy() or []


@router.get("/meters/raw", response_model=list[MeterNumbers])
def list_meters_raw(plant: Plant) -> list[MeterNumbers]:
    """The same meters as plain numbers (no formatting), rounded to 3 decimals."""
    return [
        MeterNumbers(
            id=m.values.id,
            volts=m.values.volts, amps=m.values.amps, hz=m.values.hz, powerFactor=m.values.power_factor,
            kw=round(m.values.power.kw, 3), kva=round(m.values.power.kva, 3), kvar=round(m.values.power.kvar, 3),
            kwh=round(m.kwh, 3),
        )
        for m in plant.state.meters.values()
    ]
