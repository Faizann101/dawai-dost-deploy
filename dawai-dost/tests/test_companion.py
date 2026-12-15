"""Companion apps: taken taps from the patient app, caregiver invite + view."""
import json
from datetime import datetime, timedelta, timezone

import pytest

from backend.api import app as api
from tests.test_api import _resolve_everything


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "RUNTIME", tmp_path)
    api._sessions.clear()
    return api.create_app().test_client()


@pytest.fixture()
def plan_id(client):
    state = client.post("/api/prescriptions?replay=6&without_adaption=1").get_json()
    _resolve_everything(client, state["review_id"], state)
    r = client.post(f"/api/prescriptions/{state['review_id']}/approve", json={"pharmacist_id": "ph1", "language": "hi"})
    return r.get_json()["plan_id"]


def _scheduled(client, plan_id):
    plan = client.get(f"/api/plans/{plan_id}").get_json()
    for n, m in enumerate(plan["medicines"]):
        if m["as_needed"]:
            continue
        for s, q in m["dosage"].items():
            if q:
                return n, s
    raise AssertionError("no scheduled dose in replay plan")


def today():
    return datetime.now(timezone.utc).date().isoformat()


def test_nothing_before_approval(client):
    client.post("/api/prescriptions?replay=6&without_adaption=1")
    assert client.get("/api/plans/nope/doses").status_code == 404
    assert client.post("/api/plans/nope/doses", json={"day": today(), "med": 0, "slot": "morning"}).status_code == 404
    assert client.post("/api/plans/nope/caregiver-invite").status_code == 404
    assert client.get("/api/caregiver/DD-ABCDEF").status_code == 404
    assert client.get("/api/plans/..%2Fapproved%2Fx/doses").status_code == 404


def test_tap_is_recorded_once(client, plan_id):
    med, slot = _scheduled(client, plan_id)
    r = client.post(f"/api/plans/{plan_id}/doses", json={"day": today(), "med": med, "slot": slot})
    assert r.status_code == 201 and r.get_json()["added"] == 1
    r = client.post(f"/api/plans/{plan_id}/doses", json={"day": today(), "med": med, "slot": slot})
    assert r.status_code == 200 and r.get_json()["added"] == 0
    doses = client.get(f"/api/plans/{plan_id}/doses").get_json()["doses"]
    assert len(doses) == 1 and doses[0]["med"] == med and doses[0]["slot"] == slot


def test_offline_batch_sync(client, plan_id):
    med, slot = _scheduled(client, plan_id)
    batch = [{"day": today(), "med": med, "slot": slot}] * 3
    r = client.post(f"/api/plans/{plan_id}/doses", json={"doses": batch})
    assert r.get_json()["added"] == 1


def test_rejects_bad_taps(client, plan_id):
    plan = client.get(f"/api/plans/{plan_id}").get_json()
    med, slot = _scheduled(client, plan_id)
    url = f"/api/plans/{plan_id}/doses"
    assert client.post(url, json={"day": today(), "med": 99, "slot": slot}).status_code == 400
    assert client.post(url, json={"day": today(), "med": med, "slot": "noon"}).status_code == 400
    assert client.post(url, json={"day": "yesterday", "med": med, "slot": slot}).status_code == 400
    far = (datetime.now(timezone.utc).date() + timedelta(days=60)).isoformat()
    assert client.post(url, json={"day": far, "med": med, "slot": slot}).status_code == 400
    m = plan["medicines"][med]
    empty = next((s for s, q in m["dosage"].items() if not q), None)
    if empty:
        assert client.post(url, json={"day": today(), "med": med, "slot": empty}).status_code == 400


def test_caregiver_sees_names_and_taps(client, plan_id):
    med, slot = _scheduled(client, plan_id)
    client.post(f"/api/plans/{plan_id}/doses", json={"day": today(), "med": med, "slot": slot})
    code = client.post(f"/api/plans/{plan_id}/caregiver-invite").get_json()["invite_code"]
    assert code == client.post(f"/api/plans/{plan_id}/caregiver-invite").get_json()["invite_code"]
    view = client.get(f"/api/caregiver/{code.lower()}").get_json()
    assert view["plan_id"] == plan_id and len(view["medicines"]) == 4
    assert all(m["name"] for m in view["medicines"])
    assert len(view["doses"]) == 1
    text = json.dumps(view).lower()
    assert "ph1" not in text and "audit" not in text


def test_patient_routes_never_carry_names(client, plan_id):
    med, slot = _scheduled(client, plan_id)
    client.post(f"/api/plans/{plan_id}/doses", json={"day": today(), "med": med, "slot": slot})
    client.post(f"/api/plans/{plan_id}/caregiver-invite")
    text = (json.dumps(client.get(f"/api/plans/{plan_id}").get_json())
            + json.dumps(client.get(f"/api/plans/{plan_id}/doses").get_json())).lower()
    for name in ("calpol", "delcon", "levolin", "meftal", "ph1"):
        assert name not in text


def test_batch_keeps_good_taps_and_lists_bad_ones(client, plan_id):
    med, slot = _scheduled(client, plan_id)
    r = client.post(f"/api/plans/{plan_id}/doses",
                    json={"doses": [{"day": today(), "med": 99, "slot": slot}, {"day": today(), "med": med, "slot": slot}]})
    body = r.get_json()
    assert r.status_code == 201 and body["added"] == 1
    assert [x["index"] for x in body["rejected"]] == [0]
