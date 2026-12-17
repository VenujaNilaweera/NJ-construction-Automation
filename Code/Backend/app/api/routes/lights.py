"""Lights screen: the two lighting groups the PLC switches."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.api.deps import Logins, Plant, Token, send_command
from app.api.schemas import LightCommand, LightItem
from app.services.live_state import LiveState
from app.sources.base import Command

router = APIRouter(prefix="/api/lights", tags=["lights"])

GROUPS: dict[str, tuple[str, Command]] = {
    "indoor": ("Indoor lights", Command.LIGHT_INDOOR),
    "outdoor": ("Outdoor lights", Command.LIGHT_OUTDOOR),
}


def build_item(state: LiveState, light_id: str) -> LightItem:
    name, command = GROUPS[light_id]
    on, requested = state.is_on(command), state.is_requested(command)
    # `commanded` is sent only while it differs from the confirmed state (the UI then shows "Turning on...").
    return LightItem(id=light_id, name=name, on=on, commanded=requested if requested != on else None,
                     readOnly=requested is None)


@router.get("", response_model_exclude_none=True)
def list_lights(plant: Plant) -> list[LightItem]:
    return [build_item(plant.state, light_id) for light_id in GROUPS]


@router.post("/{light_id}", response_model_exclude_none=True)
async def command_light(light_id: str, body: LightCommand, plant: Plant, logins: Logins, token: Token) -> LightItem:
    if light_id not in GROUPS:
        raise HTTPException(404, f"Unknown light '{light_id}'")
    await send_command(plant, logins, token, GROUPS[light_id][1], body.on)
    return build_item(plant.state, light_id)
