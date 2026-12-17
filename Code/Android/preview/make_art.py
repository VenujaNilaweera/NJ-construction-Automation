"""Rebuild app/src/main/assets/art.js from the desktop app's drawings. Run from anywhere."""
import json
import re
from pathlib import Path

CODE = Path(__file__).resolve().parents[2]
DRAWINGS = {"tank": "overhead-tank", "pump": "water-pump", "valve": "garden-valve", "sump": "water-sump", "meter": "water-meter"}
# from UI/public/alarms: the pictures and status marks of the Alarms screen
ALARM_DRAWINGS = {"aSump": "water-sump-low-level", "aTank": "overhead-tank-low-level", "aPump": "water-pump-trip",
                  "aSolar": "solar-failure", "aTemp": "server-temperature",
                  "ok": "status-normal", "bad": "status-alarm", "unknown": "status-unknown"}


def clean(key: str, svg: str) -> str:
    svg = re.sub(r"<metadata>.*?</metadata>|<title>.*?</title>", "", svg, flags=re.S)
    root_end = svg.index(">")
    root = re.sub(r' (?:width|height|role|aria-label|xmlns:c2pa)="[^"]*"', "", svg[:root_end])
    svg = root + svg[root_end:]
    # The drawings share gradient names ("blue", "silver"): give each its own so they do not clash.
    svg = re.sub(r'\bid="([^"]+)"', lambda m: f'id="{key}-{m[1]}"', svg)
    svg = re.sub(r"url\(#([^)]+)\)", lambda m: f"url(#{key}-{m[1]})", svg)
    svg = re.sub(r'href="#([^"]+)"', lambda m: f'href="#{key}-{m[1]}"', svg)
    ids = set(re.findall(r'\bid="([^"]+)"', svg))
    missing = set(re.findall(r"url\(#([^)]+)\)", svg)) - ids
    assert not missing, f"{key}: references without a definition: {missing}"
    return svg.strip()


def build(equipment_folder: str, alarms_folder: str, alarms: dict = ALARM_DRAWINGS) -> dict:
    folders = ((equipment_folder, DRAWINGS), (alarms_folder, alarms))
    return {key: clean(key, (CODE / "UI/public" / folder / f"{name}.svg").read_text(encoding="utf-8"))
            for folder, names in folders for key, name in names.items()}


art = build("equipment", "alarms")
# The earlier coloured drawings (Settings > Appearance > Equipment style > Cartoon). The status marks are shared.
cartoon_alarms = {k: v for k, v in ALARM_DRAWINGS.items() if k.startswith("a")}
cartoon = {**art, **build("equipment-cartoon", "alarms-cartoon", cartoon_alarms)}
(CODE / "Android/app/src/main/assets/art.js").write_text(
    "// Equipment drawings from the desktop app, made by preview/make_art.py. Do not edit by hand.\n"
    f"const ART = {json.dumps(art)};\n"
    f"const ART_CARTOON = {json.dumps(cartoon)};\n", encoding="utf-8", newline="\n")
for key, svg in art.items():
    print(key, len(svg), re.findall(r'\bid="([^"]+)"', svg))
print("cartoon:", sorted(cartoon))
