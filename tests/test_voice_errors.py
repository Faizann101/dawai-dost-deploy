"""ElevenLabs failures are explained (terminal + pharmacist screen); suspect names are flagged, never changed."""
import io
import json
import urllib.error

import pytest

from backend.gate.name_check import name_warnings, unit_warnings
from backend.rules_parser.parser import parse_line
from backend.voice import tts
from tests.test_voice_visual import _approve, client  # noqa: F401  (fixture)

FREE_PLAN_402 = json.dumps({"detail": {"type": "payment_required", "code": "paid_plan_required",
                                       "message": "Free users cannot use library voices via the API.",
                                       "status": "payment_required", "request_id": "x"}})


def _http_error(code, body):
    def fail(req, timeout=None):
        raise urllib.error.HTTPError(req.full_url, code, "err", {}, io.BytesIO(body.encode()))
    return fail


def test_free_plan_402_is_logged_and_explained(client, monkeypatch, capsys):
    rid, pid = _approve(client, "hi")
    monkeypatch.setenv("ELEVENLABS_API_KEY", "sk-secret-test")
    monkeypatch.setattr(tts.urllib.request, "urlopen", _http_error(402, FREE_PLAN_402))
    r = client.get(f"/api/prescriptions/{rid}/voice/1?lang=hi")
    assert r.status_code == 502
    body = r.get_json()
    assert body["reason"] == "paid_plan_required"
    assert "premade" in body["hint"] and body["fallback"] == "browser_speech"
    err = capsys.readouterr().err
    assert "paid_plan_required" in err and "Free users cannot use library voices" in err and "[voice] Fix:" in err
    assert "sk-secret-test" not in err and "sk-secret-test" not in r.get_data(as_text=True)


def test_unreachable_and_bad_key_reasons(client, monkeypatch):
    rid, pid = _approve(client, "hi")
    monkeypatch.setenv("ELEVENLABS_API_KEY", "k")
    monkeypatch.setattr(tts.urllib.request, "urlopen", _http_error(401, '{"detail":{"status":"invalid_api_key","message":"bad"}}'))
    assert client.get(f"/api/plans/{pid}/voice/0?lang=en").get_json()["reason"] == "invalid_api_key"

    def down(req, timeout=None):
        raise urllib.error.URLError("certificate verify failed")
    monkeypatch.setattr(tts.urllib.request, "urlopen", down)
    assert client.get(f"/api/plans/{pid}/voice/0?lang=en").get_json()["reason"] == "unreachable"


def test_no_key_reason(client):
    rid, pid = _approve(client)
    assert client.get(f"/api/plans/{pid}/voice/0?lang=hi").get_json()["reason"] == "not_configured"


def test_default_voices_work_on_free_plans():
    assert set(tts.DEFAULT_VOICES.values()).isdisjoint(tts.LIBRARY_VOICES.values())


# ---- names ---------------------------------------------------------------------------------------

@pytest.mark.parametrize("name", ["Metformin hydrochloride 500 mg tablet Sig", "Acyclovir 400 1", "Limcee 500 1",
                                  "Zincovit 1", "Paracetamol 500 take after food"])
def test_suspect_names_are_flagged(name):
    assert name_warnings(name)


@pytest.mark.parametrize("name", ["Acyclovir 400", "Pan 40", "Calpol (250/5)", "Vitamin B12", "T. Acyclovir 400",
                                  "Metformin hydrochloride 500 mg tablet", "Insulin glargine 100 units", "Signoflam"])
def test_ordinary_names_are_not_flagged(name):
    assert name_warnings(name) == []


def test_tablet_read_as_capsule_is_flagged():
    assert unit_warnings("Lisinopril 10 mg tablet", "tablet", "capsule")
    assert unit_warnings("Lisinopril 10 mg", "tablet", "tablet") == []


def test_parser_stops_the_name_at_sig_and_keeps_the_rest():
    m = parse_line(1, "Metformin hydrochloride 500 mg tablet Sig: Take 1 tablet by mouth twice daily with food")
    assert m["medicine_name"] == "Metformin hydrochloride 500 mg tablet"
    assert parse_line(1, "Signoflam 1-0-1 x 5 days")["medicine_name"] == "Signoflam"


def test_review_state_reports_name_warnings_without_changing_names(client):
    state = client.post("/api/prescriptions?replay=6&without_adaption=1").get_json()
    rid = state["review_id"]
    line = state["gate"]["lines"][0]["line_index"]
    r = client.post(f"/api/prescriptions/{rid}/decide",
                    json={"line_index": line, "field": "medicine_name", "value": "Acyclovir 400 1"}).get_json()
    w = r["name_warnings"][str(line)] if str(line) in r["name_warnings"] else r["name_warnings"][line]
    assert w["value"] == "Acyclovir 400 1" and w["current"]
