"""
The one icon set for every screen (pharmacist, patient, caregiver).

icon_set.json is exported from the patient app's own icon components (dawai-patient/tools/export-icons.jsx),
so the patient interface's icons ARE the icons. At approval the backend copies the icons a plan needs into
the approved plan; every app draws those stored SVGs instead of drawing its own.

looks.json is the colour + shape per medicine position (one look per medicine, distinct in greyscale too).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
SLOTS = ("morning", "afternoon", "evening", "night")


@lru_cache(maxsize=1)
def icon_set() -> dict:
    return json.loads((HERE / "icon_set.json").read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def looks() -> list[dict]:
    return json.loads((HERE / "looks.json").read_text(encoding="utf-8"))


def look_for(n: int) -> dict:
    """Colour + shape + the token SVG for the n-th medicine of a plan."""
    look = looks()[n % len(looks())]
    return {**look, "token_svg": icon_set()["tokens"][f"{look['shape']}:{look['colour']}"]}


def plan_visual(medicines: list[dict]) -> dict:
    """The icons an approved plan needs, stored IN the plan (so a later icon change never alters an old plan)."""
    s = icon_set()
    foods = {m.get("food_relation") for m in medicines}
    return {
        "version": s["version"],
        "slots": dict(s["slots"]),
        "food": {k: v for k, v in s["food"].items() if k in foods},
        "as_needed": s["as_needed"],
        "quantity": dict(s["quantity"]),
    }


def full_visual() -> dict:
    """Everything, for screens that show a plan before it is approved (pharmacist preview)."""
    s = icon_set()
    return {"version": s["version"], "slots": s["slots"], "food": s["food"], "as_needed": s["as_needed"],
            "quantity": s["quantity"], "looks": [look_for(n) for n in range(len(looks()))]}
