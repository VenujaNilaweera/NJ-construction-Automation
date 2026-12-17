"""The Excel file: valid parts, escaped text, real numbers."""
import io
import zipfile
from datetime import datetime
from xml.dom.minidom import parseString

from app.db import queries
from app.domain import report

NOW = datetime(2026, 12, 8, 12, 0)


def test_report_is_a_valid_workbook(monkeypatch):
    monkeypatch.setattr(queries, "energy", lambda *a: {("ceb", "2026-12-08 09"): 4.0, ("gen", "2026-12-08 09"): 1.0})
    monkeypatch.setattr(queries, "water", lambda *a: {"2026-12-08 09": 12.0})
    monkeypatch.setattr(queries, "minutes", lambda *a: [dict(taken_at=NOW, meter="ceb", volts=415.0, amps=9.5, hz=50.0, pf=0.8, kw=5.46)])
    monkeypatch.setattr(queries, "site", lambda *a: [])
    monkeypatch.setattr(queries, "water_used", lambda *a: 12.0)
    monkeypatch.setattr(queries, "events_between", lambda *a: [dict(happened_at=NOW, name="Pump <trip> & co", state="Alarm")])
    files = zipfile.ZipFile(io.BytesIO(report.build("all", "today", NOW, detail=True)))
    for name in files.namelist():
        parseString(files.read(name))  # raises if the XML is broken
    assert b"<v>5.0</v>" in files.read("xl/worksheets/sheet1.xml")  # total = CEB + generator
    assert b"Pump &lt;trip&gt; &amp; co" in files.read("xl/worksheets/sheet5.xml")


def test_summary_sheet_lists_every_day_with_a_total_row(monkeypatch):
    days = {("ceb", "2026-12-07"): 10.0, ("gen", "2026-12-07"): 1.0, ("ceb", "2026-12-08"): 6.0, ("ac", "2026-12-08"): 2.5}
    hours = {("ceb", "2026-12-07 09"): 10.0}
    monkeypatch.setattr(queries, "energy", lambda start, end, bucket: days if bucket == "day" else hours)
    monkeypatch.setattr(queries, "water", lambda start, end, bucket: {"2026-12-07": 329.0, "2026-12-08": 372.0} if bucket == "day" else {})
    monkeypatch.setattr(queries, "water_used", lambda *a: 701.0)
    monkeypatch.setattr(queries, "events_between", lambda *a: [])
    monkeypatch.setattr(queries, "minutes", lambda *a: [])
    monkeypatch.setattr(queries, "site", lambda *a: [])
    files = zipfile.ZipFile(io.BytesIO(report.build("all", "week", NOW)))   # the summary report
    assert files.namelist().count("xl/worksheets/sheet4.xml") == 1 and "xl/worksheets/sheet5.xml" not in files.namelist()  # Summary + 3 logs, no minute data
    sheet = files.read("xl/worksheets/sheet1.xml").decode()
    for text in ("Each day", "Total used kWh (CEB + generator)", "Total", "CEB kWh", "AC kWh"):
        assert text in sheet
    assert "<v>16.0</v>" in sheet and "<v>701.0</v>" in sheet   # ceb 10+6, water 329+372 in the Total row
    detailed = zipfile.ZipFile(io.BytesIO(report.build("all", "week", NOW, detail=True)))
    assert len(detailed.namelist()) > len(files.namelist())
