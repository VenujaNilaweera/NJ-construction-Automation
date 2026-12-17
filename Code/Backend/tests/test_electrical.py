"""The power formulas, checked against worked examples."""
import math

import pytest

from app.domain.electrical import calculate_power, integrate_energy
from app.domain.meters import METERS, decode_meter
from app.sources.simulator import LOGO_TEST_VALUES


def test_three_phase_example_from_docstring():
    p = calculate_power(400, 20, 0.9, phases=3)
    assert p.kva == pytest.approx(13.856, abs=1e-3)
    assert p.kw == pytest.approx(12.471, abs=1e-3)
    assert p.kvar == pytest.approx(math.sqrt(13.856**2 - 12.471**2), abs=1e-2)


def test_single_phase():
    p = calculate_power(230, 10, 1.0, phases=1)
    assert p.kva == pytest.approx(2.3)
    assert p.kw == pytest.approx(2.3)
    assert p.kvar == pytest.approx(0.0)


def test_energy_10kw_for_one_minute():
    assert integrate_energy(0, 10, 10, 60) == pytest.approx(10 / 60)


def test_ceb_value_set_1():
    """LOGO! state 00: 420.3 V, 20.1 A, PF 0.9  ->  14.63 kVA, 13.17 kW."""
    registers = [row[0] for row in LOGO_TEST_VALUES]
    ceb = decode_meter(next(m for m in METERS if m.id == "ceb"), registers)
    assert (ceb.volts, ceb.amps, ceb.hz, ceb.power_factor) == (420.3, 20.1, 50.1, 0.9)
    assert ceb.power.kva == pytest.approx(math.sqrt(3) * 420.3 * 20.1 / 1000)
    assert ceb.power.kw == pytest.approx(13.169, abs=1e-3)


def test_solar_is_shown_negative():
    registers = [row[0] for row in LOGO_TEST_VALUES]
    solar = decode_meter(next(m for m in METERS if m.id == "solar"), registers)
    assert solar.power.kw < 0


def test_negative_power_factor_is_not_negative_power():
    """The site's CEB meter shows PF -1.0 while the building takes power."""
    ceb = decode_meter(METERS[0], [4203, 201, 501, -10] + [0] * 12)
    assert ceb.power_factor == -1.0 and ceb.power.kw > 0
