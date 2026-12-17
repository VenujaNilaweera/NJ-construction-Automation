"""The water meter card: TODAY is the PLC counter itself; the other figures are litres counted."""
from app.api.routes.water import build_meter
from app.db.queries import counted


def test_rises_are_water_and_a_lower_number_is_a_reset():
    assert counted(525, [530, 562]) == 37
    assert counted(562, [11, 15]) == 15          # reset: 11 counted again, then 4 more
    assert counted(525, [562, 11, 15]) == 52
    assert counted(None, [269, 329]) == 329      # the very first reading counts as it is
    assert counted(100, []) == 0


SAVED = {"counter": 15.0, "yesterday": 196.0, "month": 577.0, "cumulative": 577.0}


def test_today_shows_the_counter_as_the_plc_sends_it():
    meter = build_meter(20, SAVED)   # 5 more litres than the last saved minute
    assert meter.todayL == "20.0" and meter.monthL == "582.0" and meter.cumulativeL == "582.0" and meter.yesterdayL == "196.0"


def test_after_a_reset_today_goes_down_and_the_cumulative_does_not():
    meter = build_meter(3, SAVED)
    assert meter.todayL == "3.0" and meter.cumulativeL == "580.0"


def test_plc_off_shows_the_last_saved_numbers():
    meter = build_meter(None, SAVED)
    assert meter.todayL == "15.0" and meter.cumulativeL == "577.0"


def test_no_database_no_numbers_except_the_counter():
    meter = build_meter(40, {})
    assert meter.todayL == "40.0" and meter.cumulativeL == "—" and meter.monthL == "—"
