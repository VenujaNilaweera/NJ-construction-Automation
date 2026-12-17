"""
Electrical calculations. Pure functions: numbers in, numbers out, no PLC and no web code.

Why we calculate power
----------------------
The Modbus converter gives us, per meter: voltage (V), current (A), frequency (Hz) and power
factor (PF). It does not give power, so we work it out here.

Three-phase supply (CEB, generator, AC, solar)
    The voltage we receive (~400 V) is the LINE-TO-LINE voltage, V_LL.

    Apparent power   S = √3 × V_LL × I              (VA)   what the cables carry
    Active power     P = S × PF                     (W)    what is actually used / billed
    Reactive power   Q = √(S² − P²)                 (var)  goes back and forth, does no work

    Example: 400 V, 20 A, PF 0.9
        S = 1.732 × 400 × 20 = 13,856 VA = 13.86 kVA
        P = 13,856 × 0.9     = 12,470 W  = 12.47 kW

    LIMIT: this is exact only when the three phases carry the same current. The meter gives one current,
    so an unbalanced building reads wrong. From the old system's screen (30 Nov 2026):
        CEB   420.3 V, 20.1 A  ->  14.6 kVA here, the meter itself said 8.9 kVA
        AC    419.1 V,  6.0 A  ->   4.4 kW  here, the meter itself said 2.9 kW
        Solar 418.6 V, 10.6 A  ->   7.7 kW  here, the meter itself said 7.7 kW (balanced)
    On site, read the meter's own kW and kWh registers instead of calculating them.

Single-phase supply
    S = V × I     and     P = S × PF      (V is line-to-neutral, ~230 V)

Energy (kWh)
    The test data has no kWh register, so energy is added up over time:
        E += P × Δt        (kW × hours = kWh)
    using the average of the previous and the new power (trapezoid rule).
    When the real converter provides a kWh register, use that instead: it keeps counting
    while the backend is off.
"""
from __future__ import annotations

import math
from dataclasses import dataclass

SQRT3 = math.sqrt(3)


@dataclass(frozen=True)
class PowerResult:
    kva: float    # apparent power, kilovolt-amperes
    kw: float     # active power, kilowatts
    kvar: float   # reactive power, kilovolt-amperes reactive


def calculate_power(volts: float, amps: float, power_factor: float, phases: int = 3) -> PowerResult:
    """
    Power from voltage, current and power factor.

    volts         line-to-line voltage for 3-phase, line-to-neutral for 1-phase
    amps          current per phase
    power_factor  0 to 1 (a negative PF from some meters means power flowing backwards;
                  we keep the sign so P comes out negative too)
    phases        3 or 1
    """
    if phases not in (1, 3):
        raise ValueError("phases must be 1 or 3")

    factor = SQRT3 if phases == 3 else 1.0
    va = factor * volts * amps                 # apparent power, VA
    w = va * power_factor                      # active power, W
    var = math.sqrt(max(va * va - w * w, 0.0))  # reactive power, var (never negative)

    return PowerResult(kva=va / 1000, kw=w / 1000, kvar=var / 1000)


def integrate_energy(kwh_so_far: float, kw_before: float, kw_now: float, seconds: float) -> float:
    """
    Add the energy used in the last `seconds` to a running kWh total (trapezoid rule).

    Example: 10 kW for 60 s  ->  10 × (60 / 3600) = 0.1667 kWh
    """
    if seconds <= 0:
        return kwh_so_far
    average_kw = (kw_before + kw_now) / 2
    return kwh_so_far + average_kw * seconds / 3600
