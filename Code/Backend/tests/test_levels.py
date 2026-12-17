"""Raw analog value to fill level."""
import pytest

from app.domain.levels import fill_level, level_label


@pytest.mark.parametrize("raw, fill, label", [
    (875, 1.0, "High level"), (900, 1.0, "High level"), (437, 0.5, "Medium level"), (0, 0.0, "Low level"), (-5, 0.0, "Low level"),
])
def test_fill_level(raw, fill, label):
    assert fill_level(raw, 875) == pytest.approx(fill, abs=0.01)
    assert level_label(fill_level(raw, 875)) == label
