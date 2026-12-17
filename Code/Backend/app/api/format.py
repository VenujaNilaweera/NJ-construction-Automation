"""Number formatting for the UI: '362,787.0', never '-0.0'."""
from __future__ import annotations

NOT_AVAILABLE = "—"


def fmt(value: float | None, decimals: int = 1) -> str:
    """1234.56 -> '1,234.6'. None -> '—'. A value that rounds to zero is shown as '0.0', not '-0.0'."""
    if value is None:
        return NOT_AVAILABLE
    rounded = round(value, decimals)
    if rounded == 0:
        rounded = 0.0  # drops the minus sign of -0.0
    return f"{rounded:,.{decimals}f}"
