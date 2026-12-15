"""
Warnings about a medicine name, for the pharmacist only. Nothing here changes a name.

A reader can let part of the directions run into the name ("Metformin 500 mg tablet Sig",
"Acyclovir 400 1"). The patient voice reads the approved name aloud, so the pharmacist is
shown why a name looks wrong and fixes it themselves (decide with a typed value).
"""
from __future__ import annotations

import re

_CHECKS = [
    (re.compile(r"(?i)\bsig\b\.?:?\s*$|\bsig\b[.:]"), "contains 'Sig' (the start of the directions)"),
    (re.compile(r"(?i)\b(?:take|by mouth|daily|twice|once|morning|night|before|after|food|days?|weeks?)\b"),
     "contains direction words"),
    (re.compile(r"\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|%)?\s+[1-4](?:\.\d+)?\s*$"),
     "ends with a bare number after the strength (likely the dose count)"),
    (re.compile(r"^[^\d]*[A-Za-z]\s+[1-4]\s*$"), "ends with a bare number (check: strength or dose count?)"),
    (re.compile(r"\d\s*[-–—]\s*\d\s*[-–—]\s*\d"), "contains a dose pattern like 1-0-1"),
    (re.compile(r"[?]"), "contains '?' (illegible)"),
]


def name_warnings(name) -> list[str]:
    if not isinstance(name, str) or not name.strip():
        return []
    return [why for rx, why in _CHECKS if rx.search(name)]


_SOLID = ("tablet", "capsule")


def unit_warnings(name, form, dose_unit) -> list[str]:
    """A tablet read aloud as "1 capsule" (or the other way round): the form, the name and the unit disagree."""
    out = []
    if form in _SOLID and dose_unit in _SOLID and form != dose_unit:
        out.append(f"form is {form} but the dose unit is {dose_unit}")
    if isinstance(name, str) and dose_unit in _SOLID:
        other = "capsule" if dose_unit == "tablet" else "tablet"
        if re.search(rf"(?i)\b{other}s?\b", name):
            out.append(f"the name says {other} but the dose unit is {dose_unit}")
    return out
