"""Every approved prescription gets its own unguessable QR id, stored in the SQLite database."""
import sqlite3

from backend.api import qr_registry
from tests.test_voice_visual import _approve, _review, client  # noqa: F401  (fixture)
from tests.test_api import _resolve_everything
from backend.api import app as api


def test_approval_makes_a_unique_random_qr_stored_in_the_db(client, monkeypatch):
    monkeypatch.setenv("PATIENT_APP_URL", "http://192.168.1.20:5174")
    tokens = set()
    for _ in range(3):
        rid, pid = _approve(client)
        assert qr_registry.TOKEN.match(pid) and len(pid) == 22
        tokens.add(pid)
        row = sqlite3.connect(api.RUNTIME / "dawai.db").execute(
            "SELECT plan_id, review_id, url, revoked FROM qr_links WHERE token = ?", (pid,)).fetchone()
        assert row == (pid, rid, f"http://192.168.1.20:5174/?plan={pid}", 0)
        review = client.get(f"/api/prescriptions/{rid}").get_json()
        assert review["approved_plan"]["qr_url"] == row[2]
        assert client.get(f"/api/plans/{pid}").status_code == 200          # the patient app opens it
        assert "qr_url" not in client.get(f"/api/plans/{pid}").get_json()  # patient view: still no text
    assert len(tokens) == 3


def test_unknown_or_withdrawn_qr_is_refused(client):
    rid, pid = _approve(client)
    assert client.get("/api/plans/" + "A" * 22).status_code == 404
    with sqlite3.connect(api.RUNTIME / "dawai.db") as con:
        con.execute("UPDATE qr_links SET revoked = 1 WHERE token = ?", (pid,))
    assert client.get(f"/api/plans/{pid}").status_code == 410


def test_default_qr_address_is_this_computers_network_address(client, monkeypatch):
    monkeypatch.delenv("PATIENT_APP_URL", raising=False)
    monkeypatch.setattr(qr_registry, "lan_ip", lambda: "10.0.0.7")
    rid, pid = _approve(client)
    assert client.get(f"/api/qr/{pid}").get_json()["url"] == f"http://10.0.0.7:5174/?plan={pid}"
    assert client.get("/api/network").get_json()["patient_app"] == "http://10.0.0.7:5174/"


# ---- Supabase (PostgREST) ------------------------------------------------------------------------
import json as _json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import pytest


@pytest.fixture()
def fake_supabase(monkeypatch):
    rows, seen, plans = {}, [], {}

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _auth_ok(self):
            seen.append((self.headers.get("apikey"), self.headers.get("Authorization")))
            return self.headers.get("apikey") == "service-key"

        def do_POST(self):
            body = _json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            table = urlparse(self.path).path.removeprefix("/rest/v1/")
            if not self._auth_ok() or table not in ("qr_links", "plans"):
                self.send_response(401); self.end_headers(); return
            if table == "qr_links":
                rows[body["token"]] = body
            else:
                plans[body["plan_id"]] = body
            self.send_response(201); self.end_headers()

        def do_GET(self):
            q = parse_qs(urlparse(self.path).query)
            table = urlparse(self.path).path.removeprefix("/rest/v1/")
            src, field = (rows, "token") if table == "qr_links" else (plans, "plan_id")
            tok = q[field][0].removeprefix("eq.")
            out = [src[tok]] if tok in src and self._auth_ok() else []
            data = _json.dumps(out).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers()
            self.wfile.write(data)

    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    monkeypatch.setenv("SUPABASE_URL", f"http://127.0.0.1:{srv.server_port}")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-key")
    H.plans = plans
    yield rows, seen
    srv.shutdown()


def test_supabase_stores_the_qr_and_answers_lookups(client, fake_supabase):
    rows, seen = fake_supabase
    rid, pid = _approve(client)
    assert rows[pid]["review_id"] == rid and rows[pid]["revoked"] is False and pid in rows[pid]["url"]
    assert not (api.RUNTIME / "dawai.db").exists()                          # nothing in SQLite
    assert client.get(f"/api/plans/{pid}").status_code == 200
    rows[pid]["revoked"] = True
    assert client.get(f"/api/plans/{pid}").status_code == 410
    assert all(a == "service-key" for a, _ in seen)
    assert "service-key" not in client.get("/api/network").get_data(as_text=True)


def test_supabase_down_means_no_approval(client, monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "http://127.0.0.1:9")                 # nothing listens there
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "k")
    state = _review(client)
    _resolve_everything(client, state["review_id"], state)
    r = client.post(f"/api/prescriptions/{state['review_id']}/approve", json={"pharmacist_id": "ph1", "language": "hi"})
    assert r.status_code == 503
    after = client.get(f"/api/prescriptions/{state['review_id']}").get_json()
    assert after["approved"] is False and after["can_approve"] is True       # pharmacist can retry
    assert not list((api.RUNTIME / "plans").glob("*.json")) if (api.RUNTIME / "plans").exists() else True


def test_plan_survives_a_server_restart_via_supabase(client, fake_supabase):
    rid, pid = _approve(client)
    before = client.get(f"/api/plans/{pid}").get_json()
    for folder in ("plans", "approved"):
        (api.RUNTIME / folder / f"{pid}.json").unlink()                     # free host wiped its disk
    assert client.get(f"/api/plans/{pid}").get_json() == before
    assert client.get(f"/api/plans/{pid}/voice").status_code == 200
    code = client.post(f"/api/plans/{pid}/caregiver-invite").get_json()["invite_code"]
    assert client.get(f"/api/caregiver/{code}").status_code == 200
