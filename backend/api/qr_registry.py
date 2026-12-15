"""
One QR per approved prescription, recorded in a database.

Each approval gets a fresh random token (secrets.token_urlsafe -> 22 letters/digits, about 128 bits),
so nobody can guess or count through other patients' links. The token is the plan id the patient app
uses everywhere (/api/plans/<token>, doses, voice, caregiver invite).

Database: Supabase (Postgres) when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are in .env; create the
table once with backend/db/supabase_qr_links.sql. The service-role key stays on the backend only.
Without those two settings: SQLite, a single file at <runtime>/dawai.db (built into Python), so the
app still runs offline. Same table either way: token, plan_id, review_id, url, created_at, revoked.

The QR opens the standalone patient app: PATIENT_APP_URL (e.g. http://192.168.1.20:5174/) if set,
otherwise http://<this computer's Wi-Fi address>:5174/ so a phone on the same network can open it.
"""
from __future__ import annotations

import json
import os
import re
import secrets
import socket
import sqlite3
import threading
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

TOKEN = re.compile(r"^[A-Za-z0-9]{16,32}$")
_lock = threading.Lock()


class StoreError(RuntimeError):
    pass


def supabase_config() -> tuple[str, str] | None:
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    return (url, key) if url and key else None


def store_name() -> str:
    return "supabase" if supabase_config() else "sqlite"


def _supabase(method: str, path: str, body=None, prefer: str = "") -> list:
    url, key = supabase_config()
    req = urllib.request.Request(
        f"{url}/rest/v1/{path}", method=method, data=json.dumps(body).encode() if body is not None else None,
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json",
                 "Accept": "application/json", **({"Prefer": prefer} if prefer else {})})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            raw = r.read()
            return json.loads(raw) if raw else []
    except urllib.error.HTTPError as e:
        detail = " ".join(e.read()[:300].decode("utf-8", "replace").split())
        hint = " Run backend/db/supabase_qr_links.sql in the Supabase SQL editor." if e.code == 404 or "qr_links" in detail else ""
        raise StoreError(f"Supabase {e.code}: {detail}.{hint}") from None
    except urllib.error.URLError as e:
        raise StoreError(f"Supabase unreachable ({e.reason}). Check SUPABASE_URL and the internet connection.") from None


def new_token() -> str:
    while True:
        t = re.sub(r"[^A-Za-z0-9]", "", secrets.token_urlsafe(24))[:22]
        if len(t) == 22:
            return t


def _db(runtime: Path) -> sqlite3.Connection:
    runtime.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(runtime / "dawai.db")
    con.execute("""CREATE TABLE IF NOT EXISTS qr_links (
        token TEXT PRIMARY KEY, plan_id TEXT NOT NULL, review_id TEXT, url TEXT NOT NULL,
        created_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0)""")
    return con


def lan_ip() -> str:
    """This computer's address on the Wi-Fi/LAN (no packet is sent). Falls back to 127.0.0.1."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def patient_app_base() -> str:
    base = os.getenv("PATIENT_APP_URL", "").strip()
    if not base and os.getenv("RENDER_EXTERNAL_URL"):          # deployed on Render: same site, /patient/
        base = os.getenv("RENDER_EXTERNAL_URL").rstrip("/") + "/patient/"
    if not base:
        base = f"http://{lan_ip()}:{os.getenv('PATIENT_APP_PORT', '5174')}/"
    return base if base.endswith("/") else base + "/"


def url_for(token: str) -> str:
    return f"{patient_app_base()}?plan={token}"


def register(runtime: Path, token: str, review_id: str | None) -> dict:
    row = {"token": token, "plan_id": token, "review_id": review_id, "url": url_for(token),
           "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "revoked": 0}
    if supabase_config():
        _supabase("POST", "qr_links", {**row, "revoked": False}, prefer="return=minimal")
        return row
    with _lock, _db(runtime) as con:
        con.execute("INSERT INTO qr_links VALUES (:token, :plan_id, :review_id, :url, :created_at, :revoked)", row)
    return row


def lookup(runtime: Path, token: str) -> dict | None:
    if not TOKEN.match(token or ""):
        return None
    if supabase_config():
        rows = _supabase("GET", f"qr_links?token=eq.{urllib.parse.quote(token)}&select=*")
        if not rows:
            return None
        r = rows[0]
        return {**r, "revoked": 1 if r.get("revoked") else 0}
    with _lock, _db(runtime) as con:
        con.row_factory = sqlite3.Row
        r = con.execute("SELECT * FROM qr_links WHERE token = ?", (token,)).fetchone()
    return dict(r) if r else None


# ---- Approved plans in Supabase too, so QR stickers keep working after the server restarts or is
# redeployed (free hosts wipe local files). Local JSON files stay the fast copy.
def save_plan(plan_id: str, plan: dict, approved: dict) -> None:
    if supabase_config():
        _supabase("POST", "plans", {"plan_id": plan_id, "plan": plan, "approved": approved},
                  prefer="resolution=merge-duplicates,return=minimal")


def ensure_local(runtime: Path, plan_id: str) -> None:
    """Bring a plan back from Supabase when this server has no local copy (after a restart)."""
    if not supabase_config() or not TOKEN.match(plan_id or ""):
        return
    if (runtime / "plans" / f"{plan_id}.json").is_file() and (runtime / "approved" / f"{plan_id}.json").is_file():
        return
    try:
        rows = _supabase("GET", f"plans?plan_id=eq.{urllib.parse.quote(plan_id)}&select=plan,approved")
    except StoreError:
        return                                   # callers answer 404/503 as before
    if rows:
        for folder, key in (("plans", "plan"), ("approved", "approved")):
            path = runtime / folder / f"{plan_id}.json"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(rows[0][key], ensure_ascii=False, indent=2), encoding="utf-8")
