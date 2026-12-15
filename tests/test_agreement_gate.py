"""
Agreement gate on REAL recorded Gemini runs (live_outputs/all_6_images) plus the Rules Parser
on hand-typed transcripts. The Adaption reader here is a TEST DOUBLE (the rules parser output
relabelled), because no fine-tuned model exists yet. It never ships as a reader.
"""
import copy
import json
from pathlib import Path

import pytest

from backend.adaption.reader import ReaderResult
from backend.gate.agreement import EXPECTED_LABELS, FIELD_IDS, READERS, run_gate
from backend.rules_parser import parser as rules
from backend.schemas.prescription_schema import ReaderOutput
from backend.transcript.model import Transcript

ROOT = Path(__file__).resolve().parents[1]


def gemini_runs(image: int) -> list[ReaderResult]:
    out = []
    for n in (1, 2, 3):
        d = json.loads((ROOT / f"live_outputs/all_6_images/image_{image}/run{n}.json").read_text(encoding="utf-8"))
        ok = d["status"] == "ok"
        out.append(ReaderResult("gemini", f"gemini_run{n}", "ok" if ok else "error", source="live",
                                output=ReaderOutput.model_validate(d["output"]) if ok else None, model=d.get("model")))
    return out


def transcript(image: int) -> Transcript:
    return Transcript.from_dict(json.loads((ROOT / f"tests/fixtures/transcripts/image_{image}.json").read_text(encoding="utf-8")))


def rules_result(t: Transcript) -> ReaderResult:
    return ReaderResult("rules_parser", "rules_parser", "ok", source="live", output=rules.parse(t))


def adaption_double(t: Transcript) -> ReaderResult:
    d = rules.parse(t).model_dump(mode="json")
    d["reader"] = "adaption"
    return ReaderResult("adaption", "adaption", "ok", source="fixture", output=ReaderOutput.model_validate(d))


def as_reader(out: ReaderOutput, reader: str, label: str, run_index=None) -> ReaderResult:
    d = out.model_dump(mode="json")
    d["reader"], d["run_index"] = reader, run_index
    if reader != "gemini":  # schema: only Gemini carries photo boxes
        for m in d["medicines"]:
            m["evidence"] = {k: None for k in m["evidence"]}
    return ReaderResult(reader, label, "ok", source="fixture", output=ReaderOutput.model_validate(d))


def five_from_lines(texts, pid="rx_syn"):
    """Five identical readings of a synthetic transcript (only to exercise the gate logic)."""
    base = rules.parse(Transcript.from_texts(pid, texts))
    return [as_reader(base, "gemini", f"gemini_run{n}", n) for n in (1, 2, 3)] + [
        as_reader(base, "adaption", "adaption"), as_reader(base, "rules_parser", "rules_parser")]


# ------------------------------------------------------------------ real recorded runs
def test_image6_syrups():
    t = transcript(6)
    g = run_gate(gemini_runs(6) + [adaption_double(t), rules_result(t)])
    assert g.prescription_id == "rx_image_6" and len(g.lines) == 4

    delcon = g.line(2)
    for s, v in zip(("morning", "afternoon", "evening", "night"), (3, 3, 0, 3)):
        fc = delcon.get(f"dosage.{s}")
        assert fc.status == "agree" and fc.value == v
    assert delcon.get("duration_days").value == 5 and delcon.get("dose_unit").value == "ml"
    assert delcon.get("food_relation").status == "flag"      # nobody wrote food
    assert delcon.status == "red"                            # and readers asked for a pharmacist

    calpol = g.line(1)                                       # 4 mL Q6H: cannot become slots
    assert calpol.get("dosage.morning").status == "flag"

    meftal = g.line(4)                                       # SOS agreed: null slots are fine
    assert meftal.get("as_needed").value is True
    assert meftal.get("dosage.morning").status == "agree" and meftal.get("dosage.morning").value is None


def test_gemini_run_disagreement_is_caught_image1():
    # Recorded runs: Drotin M read 1-0-1 in runs 1 and 3, but 1-1-1 in run 2.
    runs = gemini_runs(1)
    base = runs[0].output
    g = run_gate(runs + [as_reader(base, "adaption", "adaption"), as_reader(base, "rules_parser", "rules_parser")])
    fc = g.line(2).get("dosage.afternoon")
    assert fc.status == "flag"
    assert fc.votes["gemini_run2"] == 1.0 and fc.votes["gemini_run1"] == 0.0
    assert any("disagree" in r for r in fc.reasons)


def test_name_compare_is_trim_and_case_only_image4():
    # Runs read "T. limcee 500" and "T. Limcee 500": same name for the gate.
    runs = gemini_runs(4)
    base = runs[0].output
    g = run_gate(runs + [as_reader(base, "adaption", "adaption"), as_reader(base, "rules_parser", "rules_parser")])
    assert g.line(3).get("medicine_name").status == "agree"


def test_prefix_kept_by_gemini_vs_stripped_by_parser_is_flagged_image4():
    # Gemini keeps "T." in the name; the parser moves it to form. A real contract gap, shown honestly.
    t = transcript(4)
    g = run_gate(gemini_runs(4) + [adaption_double(t), rules_result(t)])
    fc = g.line(1).get("medicine_name")
    assert fc.status == "flag" and fc.votes["rules_parser"] == "Acyclovir 400"


def test_evidence_box_comes_from_gemini():
    g = run_gate(gemini_runs(6) + [adaption_double(transcript(6)), rules_result(transcript(6))])
    fc = g.line(2).get("medicine_name")
    assert fc.evidence is not None and set(fc.evidence) == {"ymin", "xmin", "ymax", "xmax"}
    assert fc.evidence_from.startswith("gemini_run")


def test_failed_gemini_run_is_incomplete_not_disagreement_image5():
    # image 5, run 3 ended in manual_review: Gemini has 2 of 3 runs. Nothing may be green.
    t = Transcript.from_texts("rx_image_5", ["T. Opox-CV 200mg 1-0-1", "T. Altilose-SP 1-1-1", "T. Breezy 0-0-1",
                                             "T. Slipen-D 40mg 1-0-1 [SOS]"])
    g = run_gate(gemini_runs(5) + [adaption_double(t), rules_result(t)])
    assert g.readers["gemini_run3"]["status"] == "error"
    assert g.readers["_readers"]["gemini"]["runs_ok"] == 2
    assert all(f.status != "agree" for l in g.lines for f in l.fields)
    assert any("Gemini run consistency incomplete" in r for l in g.lines for f in l.fields for r in f.reasons)
    # run 1 read "Altilose-SP", run 2 "Allitose-SP": a Gemini inconsistency, reported as such
    assert any("Gemini runs disagree" in r for r in g.line(2).get("medicine_name").reasons)


# ------------------------------------------------------------------ gate rules
def test_full_agreement_is_green_but_still_needs_approval():
    g = run_gate(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]))
    assert g.all_green and g.flagged_count == 0
    assert g.to_dict()["approval_required"] is True


def test_unavailable_reader_is_incomplete_not_agreement_or_disagreement():
    readers = five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"])
    readers[3] = ReaderResult("adaption", "adaption", "unavailable", detail="HTTP 503")
    g = run_gate(readers)
    line = g.line(1)
    assert line.status == "incomplete" and not g.all_green
    assert all(f.status == "incomplete" for f in line.fields)
    assert g.flagged_count == 0 and g.incomplete_count == len(FIELD_IDS)
    assert any("adaption" in r and "incomplete" in r for r in line.line_reasons)


def test_one_disagreeing_value_flags_only_that_field():
    readers = five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"])
    d = readers[3].output.model_dump(mode="json")
    d["medicines"][0]["duration_days"] = 7
    readers[3] = ReaderResult("adaption", "adaption", "ok", source="fixture", output=ReaderOutput.model_validate(d))
    g = run_gate(readers)
    line = g.line(1)
    assert [f.field for f in line.flagged] == ["duration_days"]
    assert line.get("duration_days").votes["adaption"] == 7


def test_reader_flag_alone_makes_field_red_even_when_values_match():
    g = run_gate(five_from_lines(["Tab Dolo 650 1-0-? PC x 3 days"]))
    line = g.line(1)
    assert line.get("dosage.morning").status == "flag" and line.status == "red"
    assert line.get("duration_days").status == "agree"


def test_agreed_unknown_is_not_green():
    g = run_gate(five_from_lines(["Tab A 1-0-1 x 5 days"]))   # no food written anywhere
    assert g.line(1).get("food_relation").status == "flag"


def test_different_medicine_counts_is_a_disagreement():
    readers = five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"])
    two = rules.parse(Transcript.from_texts("rx_syn", ["Cap Amoxil 500 1-0-1 PC x 5 days", "Tab B 0-0-1 PC x 5 days"]))
    readers[4] = as_reader(two, "rules_parser", "rules_parser")
    g = run_gate(readers)
    assert g.line(1).status == "green"
    line = g.line(2)
    assert line.status == "red" and all(f.status == "flag" for f in line.fields)
    assert any("Different medicine count" in r and "adaption" in r for r in line.line_reasons)


def test_precomputed_reader_is_reported():
    readers = five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"])
    readers[3].source = "precomputed"
    assert run_gate(readers).to_dict()["precomputed_readers"] == ["adaption"]


def test_mixed_prescriptions_rejected():
    a = five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"], pid="rx_a")
    b = five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"], pid="rx_b")
    with pytest.raises(ValueError):
        run_gate(a[:4] + b[4:])


def test_gate_never_edits_reader_values():
    readers = five_from_lines(["Tab Dolo 650 1-0-? PC x 3 days"])
    before = [copy.deepcopy(r.output.model_dump()) for r in readers]
    run_gate(readers)
    assert [r.output.model_dump() for r in readers] == before


def test_to_dict_is_json_ready():
    g = run_gate(gemini_runs(6) + [adaption_double(transcript(6)), rules_result(transcript(6))])
    d = json.loads(json.dumps(g.to_dict()))
    assert set(d["readers"]) == set(EXPECTED_LABELS) | {"_readers"}
    assert [f["field"] for f in d["lines"][0]["fields"]] == list(FIELD_IDS)


def test_reduced_gate_is_explicit_and_reported():
    readers = [r for r in five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]) if r.label != "adaption"]
    g = run_gate(readers, required=("gemini", "rules_parser"))
    assert g.all_green and g.reduced
    d = g.to_dict()
    assert d["reduced_gate"] is True and d["readers"]["adaption"]["status"] == "skipped"
    assert run_gate(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"])).to_dict()["reduced_gate"] is False



# ------------------------------------------------------------------ handoff section 12 cases
def _with(readers, label, line, **changes):
    """Copy one reader's output with some fields of one line changed (test only)."""
    i = next(k for k, r in enumerate(readers) if r.label == label)
    d = readers[i].output.model_dump(mode="json")
    m = d["medicines"][line - 1]
    for k, v in changes.items():
        if k.startswith("dosage."):
            m["dosage"][k.split(".")[1]] = v
        else:
            m[k] = v
    readers[i] = ReaderResult(readers[i].reader, label, "ok", source="fixture", output=ReaderOutput.model_validate(d))
    return readers


def test_three_readers_gemini_runs_are_one_reader():
    g = run_gate(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]))
    assert g.line(1).readers_present == list(READERS)
    assert g.readers["_readers"]["gemini"]["runs_ok"] == 3


def test_one_gemini_run_differs_is_reported_as_gemini_inconsistency():
    readers = _with(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]), "gemini_run2", 1, **{"dosage.afternoon": 1.0})
    fc = run_gate(readers).line(1).get("dosage.afternoon")
    assert fc.status == "flag" and any(r.startswith("Gemini runs disagree") for r in fc.reasons)
    assert not any(r.startswith("Readers disagree") for r in fc.reasons)


def test_food_relation_disagreement():
    readers = _with(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]), "adaption", 1, food_relation="before_food")
    fc = run_gate(readers).line(1).get("food_relation")
    assert fc.status == "flag" and fc.votes["adaption"] == "before_food" and fc.votes["rules_parser"] == "after_food"


def test_one_reader_null_others_have_a_value():
    readers = _with(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]), "rules_parser", 1, duration_days=None,
                    needs_pharmacist=True, reason_codes=["ambiguous_duration"], flagged_fields=["duration_days"],
                    reason_text="x")
    fc = run_gate(readers).line(1).get("duration_days")
    assert fc.status == "flag" and any(r.startswith("Missing information: rules_parser") for r in fc.reasons)


def test_medicine_order_difference_is_detected():
    a = rules.parse(Transcript.from_texts("rx_o", ["Cap Amoxil 500 1-0-1 PC x 5 days", "Tab Pan 40 1-0-0 AC x 5 days"]))
    b = rules.parse(Transcript.from_texts("rx_o", ["Tab Pan 40 1-0-0 AC x 5 days", "Cap Amoxil 500 1-0-1 PC x 5 days"]))
    readers = [as_reader(a, "gemini", f"gemini_run{n}", n) for n in (1, 2, 3)] + [
        as_reader(a, "adaption", "adaption"), as_reader(b, "rules_parser", "rules_parser")]
    g = run_gate(readers)
    assert all(l.status == "red" for l in g.lines)
    assert any("Possible order difference" in r for r in g.line(1).line_reasons)


def test_shared_contract_failure_flags_the_field_even_when_values_agree():
    # Every reader claims a 7-day duration for a line whose text has no duration wording.
    readers = five_from_lines(["Cap Amoxil 500 1-0-1 PC"])
    for lab in EXPECTED_LABELS:
        readers = _with(readers, lab, 1, duration_days=7, needs_pharmacist=False, reason_codes=[], flagged_fields=[],
                        reason_text=None)
    fc = run_gate(readers).line(1).get("duration_days")
    assert fc.status == "flag" and any("Shared contract check failed" in r for r in fc.reasons)


def test_original_reader_outputs_are_kept_in_the_result():
    readers = _with(five_from_lines(["Cap Amoxil 500 1-0-1 PC x 5 days"]), "adaption", 1, duration_days=7)
    line = run_gate(readers).line(1)
    assert line.get("duration_days").votes == {"gemini_run1": 5, "gemini_run2": 5, "gemini_run3": 5,
                                               "adaption": 7, "rules_parser": 5}
    assert set(line.source_lines) == set(EXPECTED_LABELS)
