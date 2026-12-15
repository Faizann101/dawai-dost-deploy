"""Pharmacist review/approval, the Adaption reader's three paths, and transcript parsing."""
import json
import urllib.error

import pytest

from backend.adaption import reader as adaption
from backend.adaption.reader import ReaderResult
from backend.gate.agreement import run_gate
from backend.gate.review import ReviewError, ReviewSession
from backend.rules_parser import parser as rules
from backend.schemas.prescription_schema import ReaderOutput
from backend.transcript.model import Transcript
from backend.transcript.transcriber import _parse


def five(texts, pid="rx_r"):
    base = rules.parse(Transcript.from_texts(pid, texts)).model_dump(mode="json")
    out = []
    for reader, label, run in [("gemini", "gemini_run1", 1), ("gemini", "gemini_run2", 2), ("gemini", "gemini_run3", 3),
                               ("adaption", "adaption", None), ("rules_parser", "rules_parser", None)]:
        d = dict(base, reader=reader, run_index=run)
        out.append(ReaderResult(reader, label, "ok", source="fixture", output=ReaderOutput.model_validate(d)))
    return out


# ------------------------------------------------------------------ review
def test_green_plan_still_needs_explicit_approval():
    s = ReviewSession(run_gate(five(["Cap Amoxil 500 1-0-1 PC x 5 days"])))
    assert s.can_approve() and s.approved is None
    plan = s.approve("pharm_01", "hi")
    assert plan["medicines"][0]["dosage"] == {"morning": 1.0, "afternoon": 0.0, "evening": 0.0, "night": 1.0}
    assert plan["language"] == "hi" and plan["approved_by"] == "pharm_01"


def test_approve_blocked_until_every_flag_is_resolved():
    s = ReviewSession(run_gate(five(["Tab A 1-0-1 x 5 days"])))     # food not written
    assert (1, "food_relation") in s.pending_fields() and not s.can_approve()
    with pytest.raises(ReviewError, match="not reviewed"):
        s.approve("pharm_01", "hi")
    s.decide(1, "food_relation", value="after_food", note="Confirmed with patient's doctor")
    s.acknowledge(1)
    assert s.can_approve()
    assert s.approve("pharm_01", "ta")["medicines"][0]["food_relation"] == "after_food"


def test_choose_a_readers_value_and_audit_keeps_all_votes():
    readers = five(["Cap Amoxil 500 1-0-1 PC x 5 days"])
    d = readers[3].output.model_dump(mode="json")
    d["medicines"][0]["duration_days"] = 7
    readers[3] = ReaderResult("adaption", "adaption", "ok", source="fixture", output=ReaderOutput.model_validate(d))
    s = ReviewSession(run_gate(readers))
    dec = s.decide(1, "duration_days", use_reader="gemini_run1")
    assert dec.value == 5 and dec.reader_values["adaption"] == 7 and dec.was_flagged
    plan = s.approve("pharm_01", "hi")
    assert plan["audit"]["decisions"][0]["chosen_from"] == "gemini_run1"


@pytest.mark.parametrize("field,value", [
    ("food_relation", "after dinner"), ("dosage.morning", -1), ("dosage.night", "1"), ("duration_days", 2.5),
    ("duration_days", 0), ("as_needed", "no"), ("medicine_name", "  "), ("form", "lotion"),
])
def test_bad_values_rejected(field, value):
    s = ReviewSession(run_gate(five(["Tab A 1-0-1 x 5 days"])))
    with pytest.raises(ReviewError):
        s.decide(1, field, value=value)


def test_schedule_must_be_complete():
    s = ReviewSession(run_gate(five(["Tab Dolo 650 1-0-? PC x 3 days"])))
    for slot in ("morning", "afternoon", "evening", "night"):
        s.decide(1, f"dosage.{slot}", use_reader="gemini_run1")       # night stays unknown
    s.acknowledge(1)
    assert any("every time slot" in p for p in s.problems())
    s.decide(1, "dosage.night", value=1)
    assert s.can_approve()


def test_as_needed_has_no_fixed_times():
    s = ReviewSession(run_gate(five(["Tab Z SOS PC x 3 days"])))
    s.acknowledge(1)
    s.decide(1, "dosage.morning", value=1)
    assert any("as-needed" in p for p in s.problems())


def test_remove_cancelled_medicine():
    s = ReviewSession(run_gate(five(["Cap Amoxil 500 1-0-1 PC x 5 days", "Tab ??? 1-0-1"])))
    with pytest.raises(ReviewError):
        s.remove_line(2, "")
    s.remove_line(2, "Struck through on the prescription")
    plan = s.approve("pharm_01", "hi")
    assert [m["line_index"] for m in plan["medicines"]] == [1]
    assert plan["audit"]["removed_lines"] == {2: "Struck through on the prescription"}


def test_language_and_pharmacist_required_and_no_edits_after_approval():
    s = ReviewSession(run_gate(five(["Cap Amoxil 500 1-0-1 PC x 5 days"])))
    with pytest.raises(ReviewError):
        s.approve("", "hi")
    with pytest.raises(ReviewError):
        s.approve("pharm_01", "fr", allowed_languages={"hi", "ta"})
    s.approve("pharm_01", "ta", allowed_languages={"hi", "ta"})
    with pytest.raises(ReviewError, match="already approved"):
        s.decide(1, "duration_days", value=3)


def test_cannot_pick_a_reader_that_has_no_reading():
    readers = [r for r in five(["Cap Amoxil 500 1-0-1 PC x 5 days"]) if r.label != "adaption"]
    s = ReviewSession(run_gate(readers))
    with pytest.raises(ReviewError):
        s.decide(1, "duration_days", use_reader="adaption")


# ------------------------------------------------------------------ adaption reader
T = Transcript.from_texts("rx_ad", ["Cap Amoxil 500 1-0-1 PC x 5 days", "Tab B 0-0-1"])
GOOD = {"medicine_name": "Amoxil 500", "form": "capsule",
        "dosage": {"morning": 1, "afternoon": 0, "evening": 0, "night": 1}, "dose_unit": "capsule",
        "food_relation": "after_food", "duration_days": 5, "as_needed": False, "max_per_day": None,
        "needs_pharmacist": False, "reason_codes": [], "reason_text": None, "flagged_fields": []}


def test_live_valid_and_invalid_lines():
    answers = iter([json.dumps(GOOD), "not json"])
    r = adaption.read_live(T, call=lambda line: next(answers))
    assert r.ok and r.source == "live"
    assert r.output.medicines[0].medicine_name == "Amoxil 500"
    bad = r.output.medicines[1]
    assert bad.needs_pharmacist and bad.medicine_name is None and 2 in r.line_errors


def test_live_answer_breaking_the_contract_becomes_an_abstention():
    wrong = dict(GOOD, food_relation=None)            # null without a flag: schema refuses it
    r = adaption.read_live(Transcript.from_texts("rx_ad", ["x"]), call=lambda line: json.dumps(wrong))
    assert r.output.medicines[0].needs_pharmacist and r.output.medicines[0].dosage.morning is None


def test_live_code_fences_are_tolerated():
    r = adaption.read_live(Transcript.from_texts("rx_ad", ["x"]), call=lambda l: "```json\n" + json.dumps(GOOD) + "\n```")
    assert r.output.medicines[0].duration_days == 5


def test_live_unreachable_is_unavailable():
    def boom(line):
        raise urllib.error.URLError("down")
    r = adaption.read_live(T, call=boom)
    assert r.status == "unavailable" and not r.ok


def test_live_not_configured(monkeypatch):
    for k in ("ADAPTION_API_BASE", "ADAPTION_API_KEY", "ADAPTION_MODEL"):
        monkeypatch.delenv(k, raising=False)
    assert adaption.read_live(T).status == "unavailable"


def test_precomputed_is_loaded_and_labelled(tmp_path):
    d = rules.parse(T).model_dump(mode="json")
    d["reader"] = "adaption"
    d["_meta"] = {"model": "test-model"}
    (tmp_path / "rx_ad.json").write_text(json.dumps(d))
    r = adaption.read_precomputed("rx_ad", tmp_path)
    assert r.ok and r.source == "precomputed" and "PRECOMPUTED" in r.detail and r.model == "test-model"


def test_precomputed_wrong_reader_or_missing(tmp_path):
    d = rules.parse(T).model_dump(mode="json")
    (tmp_path / "rx_ad.json").write_text(json.dumps(d))            # still says rules_parser
    assert adaption.read_precomputed("rx_ad", tmp_path).status == "error"
    assert adaption.read_precomputed("rx_none", tmp_path).status == "unavailable"


def test_auto_falls_back_to_precomputed_then_unavailable(monkeypatch):
    monkeypatch.delenv("ADAPTION_API_BASE", raising=False)
    r = adaption.read(Transcript.from_texts("rx_nothing_here", ["x"]), mode="auto")
    assert r.status == "unavailable" and "live:" in r.detail and "precomputed:" in r.detail
    assert adaption.read(T, mode="off").status == "unavailable"


# ------------------------------------------------------------------ transcription output parsing
def test_transcript_parse_sorts_and_checks_indexes():
    t = _parse(json.dumps({"lines": [{"line_index": 2, "text": "Tab B"}, {"line_index": 1, "text": "Tab A"}]}), "rx")
    assert [l.text for l in t.lines] == ["Tab A", "Tab B"] and t.source == "gemini_transcription"
    with pytest.raises(ValueError):
        _parse(json.dumps({"lines": [{"line_index": 1, "text": "a"}, {"line_index": 3, "text": "b"}]}), "rx")
    assert _parse(json.dumps({"lines": [{"line_index": 1, "text": ""}]}), "rx").lines[0].text is None
