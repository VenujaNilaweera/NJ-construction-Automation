"""History screen: trends and electricity use, from the recorded readings."""
from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Response

from app.domain import history, report
from app.domain.xlsx import MIME

router = APIRouter(prefix="/api/history", tags=["history"])

Range = Literal["today", "week", "month"]


@router.get("/trend")
def trend(source: str, metric: Literal["volume", "energy", "power", "voltage", "current"],
          range: Literal["now", "today", "week", "month"]) -> dict:
    if range == "now" and metric != "volume":  # only the water counter has the minute-by-minute view
        raise HTTPException(404, "Unknown history range")
    if metric != "volume" and source not in history.METER_OF:
        raise HTTPException(404, "Unknown history source")
    return history.trend(source, metric, range)


@router.get("/electricity")
def electricity(range: Range) -> dict:
    return history.electricity(range)


@router.get("/report")
def excel_report(source: Literal["all", "total", "ceb", "gen", "acs", "solar", "car", "wmeter", "alarms"] = "all",
                 range_: Literal["today", "week", "month"] = Query("today", alias="range"),
                 detail: bool = False) -> Response:
    """detail=true: also each hour, every minute reading and every water reading."""
    name = f"nj-{source}-{range_}{'-detailed' if detail else ''}-{date.today():%Y-%m-%d}.xlsx"
    return Response(report.build(source, range_, detail=detail), media_type=MIME,
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})
