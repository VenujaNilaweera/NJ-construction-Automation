"""
The four electricity meters and how their values are found in the PLC registers.

Register layout (LOG_Data.Reg, one block of 4 registers per meter):

    block start + 0   voltage       x10   (4203 -> 420.3 V)
    block start + 1   current       x10   ( 201 ->  20.1 A)
    block start + 2   frequency     x10   ( 501 ->  50.1 Hz)
    block start + 3   power factor  x10   (   9 ->   0.9)

    Reg  0..3   CEB
    Reg  4..7   Generator
    Reg  8..11  AC
    Reg 12..15  Solar
    Car charger: no registers of its own yet. It shows the AC block (a stand-in until its meter is wired).

Everything about a meter (registers, scaling, phases, sign) is in METERS below.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from app.domain.electrical import PowerResult, calculate_power

MeterKind = Literal["ceb", "generator", "ac", "solar", "car"]  # same names as the UI


@dataclass(frozen=True)
class MeterDefinition:
    id: str
    name: str
    kind: MeterKind
    first_register: int       # index into LOG_Data.Reg where this meter's block of 4 starts
    phases: int = 3           # 3 = three-phase (V is line-to-line), 1 = single-phase
    scale: float = 10.0       # raw integer / scale = real value (LOGO! test format is x10)
    sign: int = 1             # -1 shows the power as negative (the UI draws negative kW as "supplying")
    has_kva: bool = True      # the UI shows kVA only for some meters


METERS: tuple[MeterDefinition, ...] = (
    MeterDefinition("ceb", "CEB", "ceb", first_register=0),
    MeterDefinition("gen", "Generator", "generator", first_register=4),
    MeterDefinition("ac", "AC", "ac", first_register=8, has_kva=False),
    # Solar produces power, so it is shown negative, like the UI sample (-7.7 kW).
    MeterDefinition("solar", "Solar", "solar", first_register=12, sign=-1, has_kva=False),
    # STAND-IN: the same registers as AC, so it shows AC's values. Give it its own block when the PLC reads the charger.
    MeterDefinition("car", "Car Charger", "car", first_register=8, has_kva=False),
)


@dataclass(frozen=True)
class MeterValues:
    """One meter's values in real units, plus the calculated power."""

    id: str
    volts: float
    amps: float
    hz: float
    power_factor: float
    power: PowerResult


def decode_meter(meter: MeterDefinition, registers: list[int]) -> MeterValues:
    """Turn the 4 raw registers of one meter into real units and calculate its power."""
    r = meter.first_register
    if r + 4 > len(registers):
        raise ValueError(f"{meter.id}: needs registers {r}..{r + 3}, only {len(registers)} read")

    volts = registers[r] / meter.scale
    amps = registers[r + 1] / meter.scale
    hz = registers[r + 2] / meter.scale
    pf = registers[r + 3] / meter.scale

    # The site's CEB meter shows PF -1.0 while it takes +8.7 kW: there the sign means leading / lagging,
    # not direction. So the size of the PF sets the power, and `sign` sets the direction.
    p = calculate_power(volts, amps, abs(pf), meter.phases)
    if meter.sign < 0:
        p = PowerResult(kva=p.kva, kw=-p.kw, kvar=p.kvar)

    return MeterValues(meter.id, volts, amps, hz, pf, p)
