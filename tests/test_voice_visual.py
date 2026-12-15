"""Shared icons stored in the approved plan, and ElevenLabs voice from approved data only."""
import json

import pytest

from backend.api import app as api
from backend.visual import icon_set
from backend.voice import templates, tts
from tests.test_api import _resolve_everything


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "RUNTIME", tmp_path)
    monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
    monkeypatch.delenv("DAWAI_TTS_STUB", raising=False)
    monkeypatch.setattr(tts, "pregenerate", lambda texts: None)
    api._sessions.clear()
    return api.create_app().test_client()


def _review(client):
    return client.post("/api/prescriptions?replay=6&without_adaption=1").get_json()


def _approve(client, lang="hi"):
    state = _review(client)
    _resolve_everything(client, state["review_id"], state)
    r = client.post(f"/api/prescriptions/{state['review_id']}/approve", json={"pharmacist_id": "ph1", "language": lang})
    return state["review_id"], r.get_json()["plan_id"]


# ---- icons -------------------------------------------------------------------------------------

def test_plan_carries_the_patient_icon_set(client):
    rid, pid = _approve(client)
    plan = client.get(f"/api/plans/{pid}").get_json()
    s = icon_set()
    assert plan["visual"]["slots"] == s["slots"]
    assert plan["visual"]["as_needed"] == s["as_needed"]
    for k, v in plan["visual"]["food"].items():
        assert v == s["food"][k]
    for m in plan["medicines"]:
        assert m["look"]["token_svg"] == s["tokens"][f"{m['look']['shape']}:{m['look']['colour']}"]
        assert m["food_relation"] == "any" or m["food_relation"] in plan["visual"]["food"]


def test_every_app_gets_the_same_icons(client):
    rid, pid = _approve(client)
    plan = client.get(f"/api/plans/{pid}").get_json()
    review = client.get(f"/api/prescriptions/{rid}").get_json()
    shared = client.get("/api/visual").get_json()
    code = client.post(f"/api/plans/{pid}/caregiver-invite").get_json()["invite_code"]
    care = client.get(f"/api/caregiver/{code}").get_json()
    assert care["visual"] == plan["visual"]
    assert [m["look"] for m in care["medicines"]] == [m["look"] for m in plan["medicines"]]
    assert [l["token_svg"] for l in review["approved_plan"]["looks"]] == [m["look"]["token_svg"] for m in plan["medicines"]]
    assert shared["slots"] == plan["visual"]["slots"]
    assert [ {k: l[k] for k in ("colour", "shape")} for l in shared["looks"]][: len(review["looks"])] == review["looks"]


def test_icons_hold_no_text(client):
    _, pid = _approve(client)
    svgs = json.dumps(client.get(f"/api/plans/{pid}").get_json()["visual"])
    assert "<text" not in svgs and "<script" not in svgs


# ---- voice -------------------------------------------------------------------------------------

def test_no_key_means_503_and_browser_fallback(client):
    _, pid = _approve(client)
    r = client.get(f"/api/plans/{pid}/voice/0")
    assert r.status_code == 503 and r.get_json()["fallback"] == "browser_speech"
    assert client.get("/api/voice/status").get_json()["configured"] is False


def test_preview_refused_until_the_medicine_is_reviewed(client, monkeypatch):
    monkeypatch.setenv("DAWAI_TTS_STUB", "1")
    state = _review(client)
    rid = state["review_id"]
    line = state["pending_fields"][0]["line_index"]
    assert client.get(f"/api/prescriptions/{rid}/voice/{line}?lang=hi").status_code == 409
    listed = client.get(f"/api/prescriptions/{rid}/voice?lang=hi").get_json()["medicines"]
    assert any(not m["ready"] and m["text"] is None for m in listed)
    _resolve_everything(client, rid, state)
    r = client.get(f"/api/prescriptions/{rid}/voice/{line}?lang=hi")
    assert r.status_code == 200 and r.mimetype == "audio/wav"


def test_audio_is_built_only_from_approved_values(client, monkeypatch):
    sent = []

    def fake(text, lang, slow, cfg):
        sent.append((text, lang, cfg["voices"][lang], cfg["model"]))
        return b"ID3-fake-mp3"

    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-key-never-leaves-server")
    monkeypatch.setattr(tts, "_elevenlabs", fake)
    rid, pid = _approve(client, lang="hi")
    approved = json.loads((api.RUNTIME / "approved" / f"{pid}.json").read_text(encoding="utf-8"))

    r = client.get(f"/api/plans/{pid}/voice/1")
    assert r.status_code == 200 and r.data == b"ID3-fake-mp3" and r.mimetype == "audio/mpeg"
    assert sent[-1][0] == templates.script(approved["medicines"][1], "hi")
    assert approved["medicines"][1]["medicine_name"] in sent[-1][0]          # name spoken exactly as approved
    assert sent[-1][2] == tts.DEFAULT_VOICES["hi"]

    client.get(f"/api/plans/{pid}/voice/1")                                  # stored: no second call
    assert len(sent) == 1
    client.get(f"/api/plans/{pid}/voice/1?lang=en")                          # other language: new audio, English voice
    assert len(sent) == 2 and sent[-1][1] == "en" and sent[-1][2] == tts.DEFAULT_VOICES["en"]
    client.get(f"/api/plans/{pid}/voice/1?lang=en&slow=1")                   # slow: its own file
    assert len(sent) == 3

    for path in ("/api/voice/status", f"/api/plans/{pid}/voice", f"/api/prescriptions/{rid}/voice"):
        assert "test-key-never-leaves-server" not in client.get(path).get_data(as_text=True)


def test_changed_instructions_regenerate(client, monkeypatch):
    sent = []
    monkeypatch.setenv("ELEVENLABS_API_KEY", "k")
    monkeypatch.setattr(tts, "_elevenlabs", lambda text, lang, slow, cfg: sent.append(text) or b"ID3")
    state = _review(client)
    rid = state["review_id"]
    _resolve_everything(client, rid, state)
    line = state["gate"]["lines"][0]["line_index"]
    client.get(f"/api/prescriptions/{rid}/voice/{line}?lang=en")
    client.post(f"/api/prescriptions/{rid}/decide", json={"line_index": line, "field": "duration_days", "value": 9})
    client.get(f"/api/prescriptions/{rid}/voice/{line}?lang=en")
    assert len(sent) == 2 and "nine days" in sent[1] and sent[0] != sent[1]


def test_patient_voice_listing_has_no_text(client):
    _, pid = _approve(client)
    body = client.get(f"/api/plans/{pid}/voice").get_data(as_text=True).lower()
    for name in ("calpol", "delcon", "levolin", "meftal"):
        assert name not in body


def test_templates_cover_every_language():
    m = {"medicine_name": "X", "dose_unit": "tablet", "dosage": {"morning": 1, "afternoon": 0, "evening": 2, "night": 0.5},
         "food_relation": "with_food", "duration_days": 7, "as_needed": False, "max_per_day": None}
    for lang in templates.LANGUAGES:
        text = templates.script(m, lang)
        assert text.startswith("X") and "None" not in text and "{" not in text
