"""Offline tests for the Gemini extractor. No network, no API key needed."""
import copy
import json
from types import SimpleNamespace

import pytest
from google.genai import errors as gerr

from backend.gemini import extractor as ex
from backend.gemini.extractor import ExtractionStatus as S
from backend.schemas.prescription_schema import ReaderOutput

PID, RUN = "rx_test", 2
NULL_EVIDENCE = {k: None for k in ["medicine_name", "dosage", "food_relation", "duration_days", "as_needed"]}
BOX = {"ymin": 10, "xmin": 10, "ymax": 50, "xmax": 200}


def med(i=1, **kw):
    m = dict(
        line_index=i, medicine_name="Medicine A", form="tablet", source_line="Medicine A 1-0-1 PC x 5 days",
        dosage=dict(morning=1, afternoon=0, evening=0, night=1), dose_unit="tablet",
        food_relation="after_food", duration_days=5, as_needed=False, max_per_day=None,
        needs_pharmacist=False, reason_codes=[], reason_text=None, flagged_fields=[],
        evidence=dict(NULL_EVIDENCE, medicine_name=BOX),
    )
    m.update(kw)
    return m


def doc(*meds, run_index=RUN, pid=PID, reader="gemini"):
    return dict(schema_version="1.0", prescription_id=pid, reader=reader, run_index=run_index,
                medicines=list(meds) or [med()])


def flagged_food(i=1):
    return med(i, food_relation=None, needs_pharmacist=True, reason_codes=["ambiguous_food_relation"],
               flagged_fields=["food_relation"], reason_text="Food relation not stated on prescription")


def prn(i=1, **kw):
    base = dict(as_needed=True, dosage=dict(morning=None, afternoon=None, evening=None, night=None),
                duration_days=None, needs_pharmacist=True, reason_codes=["ambiguous_duration"],
                flagged_fields=["duration_days"], food_relation="any")
    base.update(kw)
    return med(i, **base)


def resp(payload, finish="STOP"):
    text = payload if isinstance(payload, str) else json.dumps(payload)
    return SimpleNamespace(text=text, prompt_feedback=None,
                           candidates=[SimpleNamespace(finish_reason=SimpleNamespace(name=finish))])


class FakeClient:
    def __init__(self, *queue):
        self.queue, self.calls, self.closed = list(queue), [], False
        self.models = SimpleNamespace(generate_content=self._gen)

    def _gen(self, model, contents, config):
        self.calls.append(dict(model=model, contents=contents, config=config))
        item = self.queue.pop(0)
        if isinstance(item, BaseException):
            raise item
        return item

    def close(self):
        self.closed = True


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    monkeypatch.setattr(ex, "_sleep", lambda s: None)


@pytest.fixture
def img(tmp_path):
    p = tmp_path / "rx.png"
    p.write_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * 32)
    return str(p)


def run(img, *queue, run_index=RUN):
    c = FakeClient(*queue)
    return ex.read_prescription_image(img, run_index, PID, client=c), c


def api_err(code, status="UNAVAILABLE"):
    cls = gerr.ServerError if code >= 500 else gerr.ClientError
    return cls(code, {"error": {"code": code, "message": f"simulated {code}", "status": status}})


# ------------------------------------------------------------------ happy paths
def test_typed_prescription_ok(img):
    r, c = run(img, resp(doc()))
    assert r.status == S.OK and r.ok and r.output.medicines[0].medicine_name == "Medicine A"
    assert len(c.calls) == 1 and not r.rejected_drafts and not r.pharmacist_attention


def test_handwritten_all_food_flagged_ok(img):
    r, _ = run(img, resp(doc(*[flagged_food(i) for i in range(1, 6)])))
    assert r.ok and r.pharmacist_attention and all(m.needs_pharmacist for m in r.output.medicines)


def test_prn_valid_ok(img):
    r, _ = run(img, resp(doc(prn())))
    assert r.ok and r.output.medicines[0].dosage.morning is None


# ------------------------------------------------------------------ Problem C (null food, no flags)
def null_food_unflagged(i=1):
    return med(i, food_relation=None)  # needs_pharmacist False -> validator must reject


def test_null_food_unflagged_then_model_adds_flags_ok(img):
    r, c = run(img, resp(doc(null_food_unflagged())), resp(doc(flagged_food())))
    assert r.ok and len(c.calls) == 2
    assert r.rejected_drafts and "needs_pharmacist" in r.attempts[0].detail
    # the correction request is multi-turn: image turn, model draft, correction turn
    assert [x.role for x in c.calls[1]["contents"]] == ["user", "model", "user"]


def test_model_invents_food_to_dodge_flag_is_rejected(img):
    invented = med(food_relation="after_food")  # valid-looking, but null -> value
    r, _ = run(img, resp(doc(null_food_unflagged())), resp(doc(invented)))
    assert r.status == S.MANUAL_REVIEW and r.failure_kind == "correction_changed_clinical_values"
    assert r.output is None and "food_relation" in r.failure_detail


def test_model_changes_a_read_value_during_correction_is_rejected(img):
    first = doc(null_food_unflagged())
    second = flagged_food(); second["duration_days"] = 7  # silently changed 5 -> 7
    r, _ = run(img, resp(first), resp(doc(second)))
    assert r.status == S.MANUAL_REVIEW and "duration_days" in r.failure_detail


def test_still_invalid_after_retries_goes_to_manual_review(img):
    r, c = run(img, *[resp(doc(null_food_unflagged())) for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW and r.output is None and len(c.calls) == 3
    assert len(r.rejected_drafts) == 3  # nothing hidden


# ------------------------------------------------------------------ Problem B (PRN)
def test_prn_with_dosage_then_corrected_by_nulling_slots(img):
    bad = prn(dosage=dict(morning=1, afternoon=0, evening=0, night=1))
    r, _ = run(img, resp(doc(bad)), resp(doc(prn())))
    assert r.ok and r.output.medicines[0].dosage.night is None


def test_prn_with_dosage_corrected_by_flipping_as_needed_is_rejected(img):
    bad = prn(dosage=dict(morning=1, afternoon=0, evening=0, night=1))
    flipped = med(as_needed=False, duration_days=None, needs_pharmacist=True,
                  reason_codes=["ambiguous_duration"], flagged_fields=["duration_days"], food_relation="any",
                  dosage=dict(morning=1, afternoon=0, evening=0, night=1))
    r, _ = run(img, resp(doc(bad)), resp(doc(flipped)))
    assert r.status == S.MANUAL_REVIEW and "as_needed" in r.failure_detail


def test_prn_never_repaired_silently(img):
    bad = prn(dosage=dict(morning=1, afternoon=None, evening=None, night=None))
    r, _ = run(img, *[resp(doc(bad)) for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW and r.output is None
    assert "as_needed=true requires all dosage slots to be null" in r.failure_detail


# ------------------------------------------------------------------ Problem D (run_index)
def test_wrong_run_index_is_not_overwritten(img):
    r, _ = run(img, *[resp(doc(run_index=1)) for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW and r.output is None
    assert "run_index must be exactly 2" in r.failure_detail
    assert json.loads(r.rejected_drafts[0])["run_index"] == 1  # original kept verbatim


def test_wrong_run_index_then_corrected(img):
    r, _ = run(img, resp(doc(run_index=1)), resp(doc(run_index=2)))
    assert r.ok and r.output.run_index == 2 and r.attempts[0].outcome == "contract_violation"


def test_wrong_prescription_id_rejected(img):
    r, _ = run(img, *[resp(doc(pid="rx_made_up")) for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW and "prescription_id" in r.failure_detail


def test_request_schema_pins_metadata_and_frozen_schema_untouched():
    before = json.dumps(ReaderOutput.model_json_schema(), sort_keys=True)
    s = ex.build_request_schema("rx_9", 3)
    p = s["properties"]
    assert p["run_index"] == {"type": "integer", "enum": [3]}
    assert p["prescription_id"]["enum"] == ["rx_9"] and p["reader"]["enum"] == ["gemini"]
    assert json.dumps(ReaderOutput.model_json_schema(), sort_keys=True) == before


def test_request_config_has_no_temperature_and_uses_json_schema(img):
    _, c = run(img, resp(doc()))
    cfg = c.calls[0]["config"]
    assert cfg.temperature is None and cfg.response_json_schema is not None and cfg.response_schema is None
    assert cfg.system_instruction == ex.GEMINI_PROMPT


# ------------------------------------------------------------------ Problem E (API errors)
@pytest.mark.parametrize("code,status", [(503, "UNAVAILABLE"), (504, "DEADLINE_EXCEEDED"), (500, "INTERNAL"), (429, "RESOURCE_EXHAUSTED")])
def test_transient_then_success(img, code, status):
    r, c = run(img, api_err(code, status), api_err(code, status), resp(doc()))
    assert r.ok and len(c.calls) == 3
    assert [a.outcome for a in r.attempts] == ["transient_api_error", "transient_api_error", "ok"]


def test_persistent_503_is_technical_failure_not_manual_review(img):
    r, c = run(img, *[api_err(503) for _ in range(ex.MAX_TRANSIENT_ATTEMPTS)])
    assert r.status == S.TECHNICAL_FAILURE and r.retryable and r.failure_kind == "http_503"
    assert r.output is None and len(c.calls) == ex.MAX_TRANSIENT_ATTEMPTS and not r.pharmacist_attention


def test_persistent_504_is_technical_failure(img):
    r, _ = run(img, *[api_err(504, "DEADLINE_EXCEEDED") for _ in range(ex.MAX_TRANSIENT_ATTEMPTS)])
    assert r.status == S.TECHNICAL_FAILURE and r.failure_kind == "http_504" and r.retryable


@pytest.mark.parametrize("code,status", [(400, "INVALID_ARGUMENT"), (401, "UNAUTHENTICATED"), (403, "PERMISSION_DENIED"), (404, "NOT_FOUND")])
def test_permanent_errors_not_retried(img, code, status):
    r, c = run(img, api_err(code, status))
    assert r.status == S.TECHNICAL_FAILURE and not r.retryable and len(c.calls) == 1
    assert r.attempts[0].outcome == "permanent_api_error"


def test_builtin_network_errors_retried(img):
    r, c = run(img, TimeoutError("read timed out"), ConnectionResetError("reset"), resp(doc()))
    assert r.ok and len(c.calls) == 3 and r.attempts[0].outcome == "network_error"


def test_httpx_style_exception_recognised(img):
    ReadTimeout = type("ReadTimeout", (Exception,), {"__module__": "httpx2"})
    r, _ = run(img, ReadTimeout("slow"), resp(doc()))
    assert r.ok


def test_programming_error_is_not_swallowed(img):
    with pytest.raises(KeyError):
        run(img, KeyError("bug"))


def test_fallback_model_used_only_after_primary_exhausted(img, monkeypatch):
    monkeypatch.setattr(ex, "GEMINI_FALLBACK_MODEL", "fallback-model")
    r, c = run(img, *[api_err(503) for _ in range(ex.MAX_TRANSIENT_ATTEMPTS)], resp(doc()))
    assert r.ok and r.model == "fallback-model"
    assert c.calls[-1]["model"] == "fallback-model" and c.calls[0]["model"] == ex.GEMINI_MODEL


# ------------------------------------------------------------------ malformed / empty / blocked
def test_malformed_json_fresh_retry_then_ok(img):
    r, c = run(img, resp('{"schema_version": "1.0", "medic'), resp(doc()))
    assert r.ok and r.attempts[0].outcome == "malformed_json"
    assert len(c.calls[1]["contents"]) == 1  # fresh request, no correction turn


def test_persistent_malformed_json_manual_review(img):
    r, _ = run(img, *[resp("not json at all") for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW and r.failure_kind == "malformed_json" and r.output is None


def test_empty_and_none_text_retried(img):
    none_resp = SimpleNamespace(text=None, prompt_feedback=None,
                                candidates=[SimpleNamespace(finish_reason=SimpleNamespace(name="STOP"))])
    r, _ = run(img, none_resp, resp("   "), resp(doc()))
    assert r.ok and [a.outcome for a in r.attempts[:2]] == ["empty_response", "empty_response"]


def test_no_candidates_is_empty_response(img):
    r, _ = run(img, *[SimpleNamespace(text=None, prompt_feedback=None, candidates=[]) for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW and r.failure_kind == "empty_response"


def test_truncated_output_not_parsed_as_valid(img):
    r, _ = run(img, resp(json.dumps(doc())[:-30], finish="MAX_TOKENS"), resp(doc()))
    assert r.ok and r.attempts[0].outcome == "truncated"


def test_safety_block_goes_to_manual_review_without_retry(img):
    r, c = run(img, resp("", finish="SAFETY"))
    assert r.status == S.MANUAL_REVIEW and r.failure_kind == "blocked" and len(c.calls) == 1


def test_prompt_feedback_block(img):
    blocked = SimpleNamespace(text=None, candidates=[], prompt_feedback=SimpleNamespace(block_reason="PROHIBITED_CONTENT"))
    r, c = run(img, blocked)
    assert r.status == S.MANUAL_REVIEW and r.failure_kind == "blocked" and len(c.calls) == 1


# ------------------------------------------------------------------ schema-level behaviours
def test_empty_medicines_rejected(img):
    d = doc(); d["medicines"] = []
    r, _ = run(img, *[resp(d) for _ in range(3)])
    assert r.status == S.MANUAL_REVIEW


def test_nothing_readable_placeholder_entry_is_valid(img):
    placeholder = med(
        medicine_name=None, source_line=None, form=None, dose_unit=None, food_relation=None,
        as_needed=None, duration_days=None, max_per_day=None,
        dosage=dict(morning=None, afternoon=None, evening=None, night=None),
        needs_pharmacist=True, reason_codes=["illegible_name", "ambiguous_duration"],
        flagged_fields=["medicine_name", "form", "dosage", "dose_unit", "food_relation", "duration_days", "as_needed"],
        evidence=NULL_EVIDENCE)
    r, _ = run(img, resp(doc(placeholder)))
    assert r.ok and r.pharmacist_attention


def test_missing_duration_without_flag_corrected(img):
    bad = med(duration_days=None, needs_pharmacist=True, reason_codes=["ambiguous_dose"], flagged_fields=["duration_days"])
    good = med(duration_days=None, needs_pharmacist=True, reason_codes=["ambiguous_duration"], flagged_fields=["duration_days"])
    r, _ = run(img, resp(doc(bad)), resp(doc(good)))
    assert r.ok


def test_missing_dosage_slot_requires_flag(img):
    bad = med(source_line="Medicine A 1-0-? PC x 5 days",
              dosage=dict(morning=1, afternoon=0, evening=0, night=None))
    good = dict(bad, needs_pharmacist=True, reason_codes=["illegible_dose"], flagged_fields=["dosage"])
    r, _ = run(img, resp(doc(bad)), resp(doc(good)))
    assert r.ok and r.pharmacist_attention
    d = r.output.medicines[0].dosage
    assert (d.morning, d.afternoon, d.evening, d.night) == (1, 0, 0, None)


# ------------------------------------------------------------------ caller errors
def test_bad_inputs_raise(tmp_path):
    with pytest.raises(FileNotFoundError):
        ex.read_prescription_image(str(tmp_path / "nope.png"), 1, client=FakeClient())
    p = tmp_path / "a.png"; p.write_bytes(b"x")
    with pytest.raises(ValueError):
        ex.read_prescription_image(str(p), 4, client=FakeClient())
    q = tmp_path / "a.pdf"; q.write_bytes(b"x")
    with pytest.raises(ValueError):
        ex.read_prescription_image(str(q), 1, client=FakeClient())


def test_client_closed_only_when_owned(img, monkeypatch):
    own = FakeClient(resp(doc(run_index=1)))
    monkeypatch.setattr(ex, "get_client", lambda: own)
    ex.read_prescription_image(img, 1, PID)
    assert own.closed
    passed = FakeClient(resp(doc(run_index=1)))
    ex.read_prescription_image(img, 1, PID, client=passed)
    assert not passed.closed