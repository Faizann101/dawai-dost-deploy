"""Web API: the full pharmacist flow on recorded data, and the zero-text patient plan."""
import json

import pytest

from backend.api import app as api


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "RUNTIME", tmp_path)
    api._sessions.clear()
    return api.create_app().test_client()


def _resolve_everything(client, rid, state):
    """Act as the pharmacist: take rules_parser's value where it has one, else type a sensible one."""
    typed = {"food_relation": "after_food", "duration_days": 5, "form": "syrup", "dose_unit": "ml",
             "as_needed": False, "max_per_day": None}
    lines = {l["line_index"]: l for l in state["gate"]["lines"]}
    for p in state["pending_fields"]:
        i, f = p["line_index"], p["field"]
        fc = next(x for x in lines[i]["fields"] if x["field"] == f)
        if fc["votes"].get("rules_parser") is not None:
            r = client.post(f"/api/prescriptions/{rid}/decide", json={"line_index": i, "field": f, "use_reader": "rules_parser"})
        elif f.startswith("dosage."):
            prn = (fc["votes"].get("rules_parser") is None
                   and next(x for x in lines[i]["fields"] if x["field"] == "as_needed")["votes"].get("rules_parser") is True)
            r = client.post(f"/api/prescriptions/{rid}/decide",
                            json={"line_index": i, "field": f, "value": None if prn else 4})
        else:
            r = client.post(f"/api/prescriptions/{rid}/decide", json={"line_index": i, "field": f, "value": typed[f]})
        assert r.status_code == 200, r.get_json()
    for i in client.get(f"/api/prescriptions/{rid}").get_json()["pending_acknowledgements"]:
        assert client.post(f"/api/prescriptions/{rid}/acknowledge", json={"line_index": i}).status_code == 200
    return client.get(f"/api/prescriptions/{rid}").get_json()


def test_full_flow_replay_image6(client):
    r = client.post("/api/prescriptions?replay=6&without_adaption=1")
    assert r.status_code == 201
    state = r.get_json()
    rid = state["review_id"]
    assert state["gate"]["reduced_gate"] is True and state["can_approve"] is False
    assert state["pending_fields"]

    # approval is refused while anything is pending
    r = client.post(f"/api/prescriptions/{rid}/approve", json={"pharmacist_id": "ph1", "language": "hi"})
    assert r.status_code == 400 and "cannot approve" in r.get_json()["error"]

    state = _resolve_everything(client, rid, state)
    assert state["can_approve"], state["problems"]

    r = client.post(f"/api/prescriptions/{rid}/approve", json={"pharmacist_id": "ph1", "language": "hi"})
    assert r.status_code == 200
    plan_id = r.get_json()["plan_id"]

    plan = client.get(f"/api/plans/{plan_id}").get_json()
    assert plan["language"] == "hi" and len(plan["medicines"]) == 4
    text = json.dumps(plan).lower()
    for name in ("calpol", "delcon", "levolin", "meftal", "syp", "ph1"):
        assert name not in text, f"patient plan leaks '{name}'"
    assert {"look", "dosage", "food_relation", "duration_days", "as_needed"} <= set(plan["medicines"][0])

    # cannot approve twice, cannot change after approval
    assert client.post(f"/api/prescriptions/{rid}/approve", json={"pharmacist_id": "ph1", "language": "hi"}).status_code == 400
    assert client.post(f"/api/prescriptions/{rid}/decide",
                       json={"line_index": 1, "field": "duration_days", "value": 9}).status_code == 400


def test_no_plan_before_approval(client):
    state = client.post("/api/prescriptions?replay=6&without_adaption=1").get_json()
    assert state["plan_id"] is None
    assert client.get("/api/plans/anything").status_code == 404


def test_strict_gate_without_adaption_cannot_be_green(client):
    state = client.post("/api/prescriptions?replay=6").get_json()
    assert state["gate"]["reduced_gate"] is False
    assert state["gate"]["incomplete_fields"] > 0 and not state["gate"]["all_green"]


def test_bad_inputs(client):
    assert client.post("/api/prescriptions").status_code == 400                     # no image
    assert client.get("/api/prescriptions/nope").status_code == 404
    rid = client.post("/api/prescriptions?replay=6&without_adaption=1").get_json()["review_id"]
    r = client.post(f"/api/prescriptions/{rid}/decide", json={"line_index": 1, "field": "food_relation", "value": "later"})
    assert r.status_code == 400
    r = client.post(f"/api/prescriptions/{rid}/approve", json={"pharmacist_id": "ph1", "language": "fr"})
    assert r.status_code == 400
    assert client.post(f"/api/prescriptions/{rid}/remove", json={"line_index": 1}).status_code == 400  # needs a reason


def test_image_is_served_for_crops(client):
    # Image 4: photos 1 and 6 show real patients and are not shipped (replay 6 runs without its photo).
    rid = client.post("/api/prescriptions?replay=4&without_adaption=1").get_json()["review_id"]
    r = client.get(f"/api/prescriptions/{rid}/image")
    assert r.status_code == 200 and r.data[:4] == b"\x89PNG"


def test_demo_images_and_approved_plan_for_pharmacist(client):
    r = client.get("/api/demo/demo_1")
    assert r.status_code == 200 and r.data[:4] == b"\x89PNG"
    assert client.get("/api/demo/../.env").status_code == 404
    assert client.get("/api/demo/demo_9").status_code == 404
    state = client.post("/api/prescriptions?replay=6&without_adaption=1").get_json()
    assert state["approved_plan"] is None


def test_adaption_register_needs_the_key(client, monkeypatch):
    monkeypatch.setenv("ADAPTION_API_KEY", "s3cret")
    monkeypatch.delenv("ADAPTION_API_BASE", raising=False)
    assert client.post("/api/adaption", json={"base": "https://x.trycloudflare.com/v1"}).status_code == 403
    bad = client.post("/api/adaption", json={"base": "https://x.trycloudflare.com/v1"}, headers={"Authorization": "Bearer nope"})
    assert bad.status_code == 403
    h = {"Authorization": "Bearer s3cret"}
    assert client.post("/api/adaption", json={"base": "http://plain.example/v1"}, headers=h).status_code == 400
    ok = client.post("/api/adaption", json={"base": "https://x.trycloudflare.com/v1"}, headers=h)
    assert ok.get_json() == {"live_configured": True}
    import os
    assert os.environ["ADAPTION_API_BASE"] == "https://x.trycloudflare.com/v1"
    assert client.post("/api/adaption", json={"base": ""}, headers=h).get_json() == {"live_configured": False}
    assert "ADAPTION_API_BASE" not in os.environ


def test_serves_built_website(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>dd</html>")
    (dist / "assets" / "app.js").write_text("console.log(1)")
    (tmp_path / "secret.txt").write_text("no")
    monkeypatch.setenv("DAWAI_FRONTEND_DIST", str(dist))
    c = api.create_app().test_client()
    assert b"dd" in c.get("/").data
    assert b"console" in c.get("/assets/app.js").data
    assert b"dd" in c.get("/some/page").data                  # unknown paths get the app
    assert c.get("/../secret.txt").status_code in (404, 200) and b"no" != c.get("/../secret.txt").data
    assert c.get("/api/nope").status_code == 404              # API typos stay errors
    assert c.get("/api/health").get_json() == {"ok": True}


def test_adaption_status_reports_reachability(client, monkeypatch):
    monkeypatch.delenv("ADAPTION_API_BASE", raising=False)
    assert client.get("/api/adaption").get_json() == {"live_configured": False, "reachable": False}
    monkeypatch.setenv("ADAPTION_API_BASE", "https://x.trycloudflare.com/v1")
    monkeypatch.setenv("ADAPTION_API_KEY", "k")
    monkeypatch.setattr(api, "_model_reachable", lambda base: True)
    assert client.get("/api/adaption").get_json() == {"live_configured": True, "reachable": True}
    monkeypatch.setattr(api, "_model_reachable", lambda base: False)
    assert client.get("/api/adaption").get_json()["reachable"] is False
