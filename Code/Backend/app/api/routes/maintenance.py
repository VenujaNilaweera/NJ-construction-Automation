"""Schedule screen: the maintenance jobs, stored in the database."""
from __future__ import annotations

import calendar
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.api.deps import Scheduler
from app.db import queries

router = APIRouter(prefix="/api/maintenance", tags=["maintenance"])

REPEAT_DAYS = {"Every 2 weeks": 14}
REPEAT_MONTHS = {"Every 1 month": 1, "Every 3 months": 3, "Every 6 months": 6}


class JobIn(BaseModel):
    """What the dialog sends (UI MaintenanceDraft)."""

    date: date
    equipment: Literal["lift", "gen", "ac", "filter", "panel"]
    task: str = Field(min_length=1, max_length=100)
    start: str = Field(pattern=r"^\d{2}:\d{2}$")
    end: str = Field(default="", pattern=r"^(\d{2}:\d{2})?$")
    repeat: str = Field(default="", max_length=30)
    remind: str = Field(default="", max_length=30)
    notes: str = Field(default="", max_length=500)

    def columns(self) -> dict:
        return {"due_date": self.date, "equipment": self.equipment, "title": self.task.strip(), "start_time": self.start,
                "end_time": self.end or None, "repeat_rule": "" if self.repeat == "Does not repeat" else self.repeat,
                "remind": self.remind, "notes": self.notes}


def clock(value: timedelta | None) -> str | None:
    """MySQL TIME arrives as a timedelta."""
    if value is None:
        return None
    minutes = int(value.total_seconds()) // 60
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def to_event(row: dict) -> dict:
    """UI MaintenanceEvent."""
    done = row["done_at"] is not None
    return {
        "id": str(row["id"]), "equipment": row["equipment"], "title": row["title"], "place": row["place"],
        "date": row["due_date"].isoformat(), "start": clock(row["start_time"]), "end": clock(row["end_time"]),
        "repeat": row["repeat_rule"] or None, "remind": row["remind"], "notes": row["notes"],
        "done": done, "overdue": not done and row["due_date"] < date.today(),
    }


def next_date(current: date, repeat: str) -> date | None:
    if repeat in REPEAT_DAYS:
        return current + timedelta(REPEAT_DAYS[repeat])
    if repeat in REPEAT_MONTHS:
        month = current.month - 1 + REPEAT_MONTHS[repeat]
        year, month = current.year + month // 12, month % 12 + 1
        return date(year, month, min(current.day, calendar.monthrange(year, month)[1]))
    return None


def existing(job_id: int) -> dict:
    row = queries.job(job_id)
    if row is None:
        raise HTTPException(404, "This job no longer exists")
    return row


@router.get("")
def list_jobs() -> list[dict]:
    return [to_event(row) for row in queries.maintenance()]


@router.post("", dependencies=[Scheduler])
def add_job(body: JobIn) -> dict:
    return to_event(existing(queries.add_job(body.columns())))


@router.put("/{job_id}", dependencies=[Scheduler])
def change_job(job_id: int, body: JobIn) -> dict:
    existing(job_id)
    queries.change_job(job_id, body.columns())
    return to_event(existing(job_id))


@router.post("/{job_id}/done", dependencies=[Scheduler])
def mark_done(job_id: int) -> dict:
    """Mark a job done. A repeating job gets its next date at once."""
    row = existing(job_id)
    if row["done_at"] is None:
        queries.change_job(job_id, {"done_at": datetime.now()})
        following = next_date(row["due_date"], row["repeat_rule"])
        if following:
            copy = {k: row[k] for k in ("equipment", "title", "place", "start_time", "end_time", "repeat_rule", "remind", "notes")}
            queries.add_job({**copy, "due_date": following})
    return to_event(existing(job_id))


@router.delete("/{job_id}", dependencies=[Scheduler])
def delete_job(job_id: int) -> dict[str, bool]:
    if not queries.delete_job(job_id):
        raise HTTPException(404, "This job no longer exists")
    return {"deleted": True}
