"""Proposed tests for the review checks. Not part of the project unless you add it."""
from types import SimpleNamespace as NS

import pytest

from backend.gemini import extractor as x


def med(i=1, line="", dose=(None, None, None, None), flags=(), name="M", food=None, days=None, boxes=None):
    return NS(line_index=i, source_line=line, medicine_name=name, dosage=NS(**dict(zip(x._SLOTS, dose))),
              flagged_fields=list(flags), needs_pharmacist=bool(flags), food_relation=food,
              duration_days=days, evidence=NS(**(boxes or {})))


def errors(*meds):
    return x._review_errors(NS(medicines=list(meds)))


BOX = NS(ymin=10, xmin=10, ymax=50, xmax=400)


@pytest.mark.parametrize("kwargs", [
    dict(line="1 - x - 1", dose=(1, 0, 0, 1)),
    dict(line="x - x - 1", dose=(0, 0, 0, 1)),
    dict(line="x - x - 1", dose=(None, None, 0, 1)),
    dict(line="3 mL TDS x 5 d", dose=(3, 3, 0, 3), days=5),
    dict(line="4 mL Q6H x 3 d", flags=["dosage"], days=3),
    dict(line="CALPOL (250/5 ml) 4 mL", dose=(4, 0, 0, 4)),
    dict(line="Pan 40 BBF", food="before_food"),
    dict(line="Drotin M BD", food="before_food", flags=["food_relation"]),
    dict(line="Caladryl lotion", flags=["dosage"]),
    dict(line="x 6 months", days=180, flags=["duration_days"]),
])
def test_accepted(kwargs):
    assert errors(med(**kwargs)) == []


@pytest.mark.parametrize("kwargs", [
    dict(line="x - x - 1", dose=(1, 0, 0, 1)),
    dict(line="1 - ? - 1", dose=(1, 0, 0, 1)),
    dict(line="1-1-0-1", dose=(1, 0, 0, 1)),
    dict(line="3 mL TDS x 5 d", dose=(1, 1, 0, 1)),
    dict(line="4 mL Q6H", dose=(4, 4, 4, 4), flags=["dosage"]),
    dict(line="Drotin M BD", food="before_food"),
    dict(line="Pan 40", food="before_food"),
    dict(line="Caladryl lotion", dose=(0.5, 0, 0, 0)),
    dict(line="x 6 months", days=180),
])
def test_rejected(kwargs):
    assert errors(med(**kwargs))


@pytest.mark.parametrize("field", ["dosage", "medicine_name", "food_relation"])
def test_shared_box(field):
    assert errors(med(1, boxes={field: BOX}), med(2, boxes={field: BOX}))
    assert not errors(med(1, boxes={field: BOX}, flags=[field]), med(2, boxes={field: BOX}, flags=[field]))


@pytest.mark.parametrize("old,new", [
    ("x - x - 1", "1 - x - 1"),
    ("3 mL TDS", "TDS"),
    ("4 mL Q6H", "4 mL"),
    ("Drotin M BD", "Drotin M"),
])
def test_correction_cannot_rewrite_dose_wording(old, new):
    final = med(line=new)
    for f in x._SCALARS:
        if not hasattr(final, f):
            setattr(final, f, None)
    final.medicine_name = None
    draft = {"medicines": [{"line_index": 1, "source_line": old}]}
    assert x._clinical_drift(draft, NS(medicines=[final]))