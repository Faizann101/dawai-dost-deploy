"""Offline tests for the shared extraction rules. Model responses are mocked; no network."""
import json
from pathlib import Path

import pytest

from backend import shared_contract as sc
from backend.gemini import extractor as ex
from backend.schemas.prescription_schema import ReaderOutput
from tests.test_gemini_extractor import NULL_EVIDENCE, doc, img, med, no_sleep, resp, run  # noqa: F401

RECORDED = Path(__file__).resolve().parents[1] / "live_outputs" / "before_change"
MORNING = "Take 1 tablet in the morning."


def dose(m, a, e, n):
    return dict(morning=m, afternoon=a, evening=e, night=n)


def simple(line=MORNING, d=(1, 0, 0, 0), **kw):
    base = dict(source_line=line, dosage=dose(*d), food_relation=None, duration_days=None,
                needs_pharmacist=True, reason_codes=["ambiguous_food_relation", "ambiguous_duration"],
                flagged_fields=["food_relation", "duration_days"])
    base.update(kw)
    return med(**base)


def check(m):
    schedule, other = sc.check(ReaderOutput.model_validate(doc(m)))
    return schedule + other


@pytest.mark.parametrize("line,expected", [
    (MORNING, (1, 0, 0, 0)),
    ("Take 1 tablet in the morning and 1 tablet in the evening.", (1, 0, 1, 0)),
    ("Tab X 500 BD x 5 days", (1, 0, 0, 1)),
    ("Tab X OD", (1, 0, 0, 0)),
    ("Tab X TDS", (1, 1, 0, 1)),
    ("Tab X HS", (0, 0, 0, 1)),
    ("1/2 tab BD", (0.5, 0, 0, 0.5)),
    ("Take half a tablet at bedtime", (0, 0, 0, 0.5)),
    ("Take quarter tablet in the morning", (0.25, 0, 0, 0)),
    ("Syp X 3 ml TDS", (3, 3, 0, 3)),
])
def test_complete_instruction_fixes_all_slots(line, expected):
    assert sc.parse_schedule(line) == expected


@pytest.mark.parametrize("line", [
    None, "Take 1 tablet twice a day", "Take 1 tablet SOS", "BD then OD", "1-0-? BD", "Syp X TDS",
    "Take 1 or 2 tablets at night", "Take 1 tablet in the morning, and more if needed",
])
def test_unclear_instruction_is_not_judged(line):
    assert sc.parse_schedule(line) is None


@pytest.mark.parametrize("d", [(1, None, None, None), (1, 0, None, 0)])
def test_null_for_an_unnamed_time_is_rejected(d):
    m = simple(d=d, flagged_fields=["food_relation", "duration_days", "dosage"])
    assert check(m)


def test_unknown_dosage_stays_null():
    m = simple("Take ?? tablet in the morning", (None, None, None, None),
               flagged_fields=["food_relation", "duration_days", "dosage"])
    assert check(m) == []


def test_three_part_pattern_follows_frozen_schema():
    # schema rule 3: a-b-c is morning, afternoon, night
    assert ex._written_pattern("1-0-1") == (1, 0, 0, 1)
    assert ex._written_pattern("1-0-1-0") == (1, 0, 1, 0)


def test_sos_is_all_null_and_zero_is_refused_by_schema():
    ok = simple("Take 1 tablet SOS", (None,) * 4, as_needed=True)
    assert check(ok) == []
    with pytest.raises(ValueError):
        ReaderOutput.model_validate(doc(simple("Take 1 tablet SOS", (0, 0, 0, 0), as_needed=True)))


@pytest.mark.parametrize("line", [
    MORNING, MORNING + " Days supply: 90", MORNING + " 90 day supply", MORNING + " Rest for 4 days",
])
def test_days_supply_and_advice_are_not_durations(line):
    m = simple(line, duration_days=90, flagged_fields=["food_relation", "duration_days"])
    assert any("duration_days" in e for e in check(m))  # even when flagged


@pytest.mark.parametrize("wording,days", [
    ("x 5 days", 5), ("x5d", 5), ("for 1 week", 7), ("for 2 weeks", 14), ("for 1 month", 30),
])
def test_explicit_durations_accepted(wording, days):
    m = simple(f"Tab X BD {wording}", (1, 0, 0, 1), duration_days=days,
               reason_codes=["ambiguous_food_relation"], flagged_fields=["food_relation"])
    assert check(m) == []


def test_invented_maximum_rejected_written_one_accepted():
    assert any("max_per_day" in e for e in check(simple(max_per_day=4)))
    assert check(simple("Take 1 tablet SOS, max 4 per day", (None,) * 4, as_needed=True, max_per_day=4)) == []


def test_fabricated_as_needed_evidence_rejected():
    box = dict(ymin=1, xmin=1, ymax=9, xmax=9)
    assert any("as_needed" in e for e in check(simple(evidence=dict(NULL_EVIDENCE, as_needed=box))))
    assert check(simple(evidence=NULL_EVIDENCE)) == []


def test_name_passes_through_untouched(img):
    name = "Metformin hydrochloride 500 mg tablet"
    r, _ = run(img, resp(doc(simple(medicine_name=name))))
    assert r.ok and r.output.medicines[0].medicine_name == name


def test_wrong_zero_null_split_gets_a_fresh_read(img):
    bad = simple(d=(1, None, None, None), flagged_fields=["food_relation", "duration_days", "dosage"])
    r, c = run(img, resp(doc(bad)), resp(doc(simple())))
    assert r.ok and r.output.medicines[0].dosage.night == 0
    assert len(c.calls[1]["contents"]) == 1  # rejected draft is not fed back
    assert len(r.rejected_drafts) == 1


def test_persistent_wrong_split_goes_to_manual_review(img):
    bad = simple(d=(1, None, None, None), flagged_fields=["food_relation", "duration_days", "dosage"])
    r, _ = run(img, *[resp(doc(bad))] * 3)
    assert not r.ok and r.output is None


def test_correction_nulls_days_supply(img):
    first = simple(duration_days=90, reason_codes=["ambiguous_food_relation"], flagged_fields=["food_relation"])
    r, c = run(img, resp(doc(first)), resp(doc(simple())))
    assert r.ok and r.output.medicines[0].duration_days is None and r.pharmacist_attention
    assert len(c.calls[1]["contents"]) == 3


def test_correction_cannot_add_duration_wording(img):
    flags = dict(duration_days=90, reason_codes=["ambiguous_food_relation"], flagged_fields=["food_relation"])
    r, _ = run(img, resp(doc(simple(**flags))), resp(doc(simple(MORNING + " for 90 days", **flags))))
    assert r.failure_kind == "correction_changed_clinical_values"


@pytest.mark.parametrize("n", [1, 2, 3])
def test_recorded_live_outputs_are_no_longer_accepted(n):
    """Real Gemini outputs from the previous code, run against the new rules."""
    out = ReaderOutput.model_validate_json((RECORDED / f"run{n}.json").read_text())
    schedule, other = sc.check(out)
    assert sum("duration_days" in e for e in other) == 3
    assert len(schedule) == (0 if n == 3 else 3)
    assert sum("as_needed" in e for e in other) == (3 if n == 3 else 0)


@pytest.mark.parametrize("line,expected", [
    ("1-1-1", (1, 1, 0, 1)),
    ("1-1-1-0", (1, 1, 1, 0)),
    ("0-0-1", (0, 0, 0, 1)),
    ("0-0-1-0", (0, 0, 1, 0)),
    ("1-0-1.", (1, 0, 0, 1)),
    ("1-?-1", (1, None, 0, 1)),
    ("?-0-1", (None, 0, 0, 1)),
    ("1-0-??-1", (1, 0, None, 1)),
])
def test_three_and_four_part_patterns(line, expected):
    assert sc.written_pattern(line) == expected


def partial(line, d, **kw):
    kw.setdefault("flagged_fields", ["food_relation", "duration_days", "dosage"])
    kw.setdefault("reason_codes", ["ambiguous_food_relation", "ambiguous_duration", "illegible_dose"])
    return simple(line, d, **kw)


@pytest.mark.parametrize("line,d", [
    ("1-?-1", (1, None, 0, 1)),
    ("1-0-?-1", (1, 0, None, 1)),
    ("2 tablets 1-?-1", (2, None, 0, 2)),
    ("3 ml 1-?-1", (3, None, 0, 3)),
])
def test_known_slots_kept_and_unknown_null(line, d):
    assert check(partial(line, d)) == []


@pytest.mark.parametrize("d", [
    (1, 0, 0, 1),                 # unknown turned into zero
    (None, None, None, None),     # known slots dropped
    (1, None, None, 1),           # known zero dropped
])
def test_partial_pattern_errors_even_when_flagged(d):
    assert check(partial("1-?-1", d))


def test_partial_pattern_must_flag_dosage():
    assert check(partial("1-?-1", (1, None, 0, 1), flagged_fields=["food_relation", "duration_days"]))


def test_unknown_turned_into_zero_is_reread(img):
    r, c = run(img, resp(doc(partial("1-?-1", (1, 0, 0, 1)))), resp(doc(partial("1-?-1", (1, None, 0, 1)))))
    assert r.ok and r.output.medicines[0].dosage.afternoon is None
    assert r.pharmacist_attention and len(c.calls[1]["contents"]) == 1


@pytest.mark.parametrize("line,expected", [
    ("2 tablets BD", (2, 0, 0, 2)),
    ("four tablets OD", (4, 0, 0, 0)),
    ("1 1/2 tablets BD", (1.5, 0, 0, 1.5)),
    ("1½ tab HS", (0, 0, 0, 1.5)),
    ("Tab X 500 mg TDS x 5 days", (1, 1, 0, 1)),
])
def test_written_quantity_preserved(line, expected):
    assert sc.parse_schedule(line) == expected


@pytest.mark.parametrize("line", ["Tab X 2 BD", "2 sachets BD", "BD as directed", "five tablets BD"])
def test_uncertain_quantity_or_incomplete_schedule_not_assumed(line):
    assert sc.parse_schedule(line) is None


def slots(m):
    d = m.dosage
    return (d.morning, d.afternoon, d.evening, d.night)


# What else is unresolved on the row: overrides applied on top of a fully resolved medicine.
UNRESOLVED = {
    "nothing": {},
    "name": dict(medicine_name=None, needs_pharmacist=True, reason_codes=["illegible_name"],
                 flagged_fields=["medicine_name"]),
    "food": dict(food_relation=None, needs_pharmacist=True, reason_codes=["ambiguous_food_relation"],
                 flagged_fields=["food_relation"]),
    "duration": dict(duration_days=None, needs_pharmacist=True, reason_codes=["ambiguous_duration"],
                     flagged_fields=["duration_days"]),
    "dosage": dict(needs_pharmacist=True, reason_codes=["low_confidence"], flagged_fields=["dosage"]),
}


def row(pattern, d, unresolved="nothing"):
    kw = dict(source_line=f"Medicine A {pattern} PC x 5 days", dosage=dose(*d))
    kw.update(UNRESOLVED[unresolved])
    return med(**kw)


@pytest.mark.parametrize("unresolved", list(UNRESOLVED))
@pytest.mark.parametrize("pattern,expected", [("1-0-1", (1, 0, 0, 1)), ("1-0-1-0", (1, 0, 1, 0))])
def test_known_dosage_survives_any_review_flag(img, pattern, expected, unresolved):
    r, c = run(img, resp(doc(row(pattern, expected, unresolved))))
    assert r.ok and len(c.calls) == 1
    assert slots(r.output.medicines[0]) == expected
    assert r.pharmacist_attention == (unresolved != "nothing")


@pytest.mark.parametrize("unresolved", list(UNRESOLVED))
@pytest.mark.parametrize("d", [(None, 0, 0, 1), (1, None, 0, 1), (1, 0, None, 1), (1, 0, 0, None), (None,) * 4])
def test_complete_pattern_may_not_be_nulled(d, unresolved):
    m = row("1-0-1", d, unresolved)
    if "dosage" not in m["flagged_fields"]:
        m.update(needs_pharmacist=True, reason_codes=m["reason_codes"] + ["illegible_dose"],
                 flagged_fields=m["flagged_fields"] + ["dosage"])
    assert check(m)


def test_partial_pattern_full_pipeline(img):
    m = row("1-0-?", (1, 0, 0, None))
    m.update(needs_pharmacist=True, reason_codes=["illegible_dose"], flagged_fields=["dosage"])
    r, _ = run(img, resp(doc(m)))
    assert r.ok and r.pharmacist_attention and slots(r.output.medicines[0]) == (1, 0, 0, None)


def test_sos_full_pipeline(img):
    m = simple("Take 1 tablet SOS", (None,) * 4, as_needed=True)
    r, _ = run(img, resp(doc(m)))
    assert r.ok and slots(r.output.medicines[0]) == (None,) * 4


@pytest.mark.parametrize("change", [
    dict(dosage=dose(None, None, None, None)), dict(medicine_name=None), dict(food_relation=None),
])
def test_correction_may_not_erase_unrelated_values(img, change):
    line = "Medicine A as before x 5 days"  # no parsable schedule, so only drift protects it
    draft = med(source_line=line, duration_days=None)  # rejected for duration only
    flags = dict(needs_pharmacist=True, reason_codes=["ambiguous_duration", "low_confidence"],
                 flagged_fields=["duration_days", "dosage", "medicine_name", "food_relation"])
    r, _ = run(img, resp(doc(draft)), resp(doc(dict(draft, **flags, **change))))
    assert not r.ok and "erased during correction" in r.failure_detail


QUANTITY_CASES = [
    ("2 tablets 1-0-1", (2, 0, 0, 2)),
    ("two tablets 1-0-1-0", (2, 0, 2, 0)),
    ("1 1/2 tablets 1-1-1", (1.5, 1.5, 0, 1.5)),
    ("2 drops 1-0-1", (2, 0, 0, 2)),
    ("2 tablets 1-0-?", (2, 0, 0, None)),
    ("2 tablets ?-0-1", (None, 0, 0, 2)),
    ("5 ml 1-0-1", (5, 0, 0, 5)),
    ("2.5 ml 1-1-1", (2.5, 2.5, 0, 2.5)),
    ("250mg/5 ml 3 ml 1-0-1", (3, 0, 0, 3)),
    ("3 ml 1-?-1", (3, None, 0, 3)),
]


def quantity_row(line, d):
    flags = ["food_relation", "duration_days"] + (["dosage"] if None in d else [])
    codes = ["ambiguous_food_relation", "ambiguous_duration"] + (["illegible_dose"] if None in d else [])
    return simple(line, d, flagged_fields=flags, reason_codes=codes)


@pytest.mark.parametrize("line,expected", QUANTITY_CASES)
def test_written_quantity_beside_pattern_accepted(img, line, expected):
    r, c = run(img, resp(doc(quantity_row(line, expected))))
    assert r.ok and len(c.calls) == 1 and slots(r.output.medicines[0]) == expected


def wrong_outputs():
    for line, expected in QUANTITY_CASES:
        q = max(v for v in expected if v)
        yield line, tuple(1 if v else v for v in expected)        # quantity ignored
        yield line, tuple(q + 1 if v else v for v in expected)    # quantity too high
        yield line, tuple(q if v == 0 else v for v in expected)   # zero filled
        if None in expected:
            yield line, tuple(q if v is None else v for v in expected)  # unknown filled


@pytest.mark.parametrize("line,wrong", list(wrong_outputs()))
def test_wrong_quantity_beside_pattern_rejected(line, wrong):
    m = quantity_row(line, wrong)
    m.update(needs_pharmacist=True, flagged_fields=["food_relation", "duration_days", "dosage"],
             reason_codes=["ambiguous_food_relation", "ambiguous_duration", "illegible_dose"])
    assert check(m)  # even when already flagged


def test_contradictory_quantity_is_not_guessed():
    line = "2 tablets 1-0-3"
    assert check(quantity_row(line, (2, 0, 0, None))) == []
    for night in (2, 3):
        assert check(quantity_row(line, (2, 0, 0, night)))


def test_correction_may_not_drop_the_written_quantity():
    draft = {"medicines": [{"line_index": 1, "source_line": "2 tablets 1-0-1"}]}
    final = ReaderOutput.model_validate(doc(simple("1-0-1", (1, 0, 0, 1))))
    assert any("quantity changed" in e for e in sc.rewrite_errors(draft, final, []))
