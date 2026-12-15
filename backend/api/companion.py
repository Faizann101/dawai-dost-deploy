"""
Companion apps API: the standalone patient app (dawai-patient) and the caregiver app (caregiver-app).

Patient app (zero text; knows only the plan id from the QR sticker):
  GET  /api/plans/<plan_id>                     (in app.py) the approved plan, no text
  GET  /api/plans/<plan_id>/doses               taken taps recorded so far
  POST /api/plans/<plan_id>/doses               {"day": "YYYY-MM-DD", "med": 0, "slot": "morning", "taken_at"?}
                                                or {"doses": [ ...same objects... ]} to sync an offline queue
                                                (bad items come back under "rejected"; the rest are kept).
                                                A repeat of the same day+med+slot is kept once (no double dose).
  POST /api/plans/<plan_id>/caregiver-invite    -> {"invite_code": "DD-XXXXXX"} (same code on every call)

Caregiver app (pairs with an invite code the patient's phone shows):
  GET  /api/caregiver/<invite_code>             plan WITH medicine names (pharmacist-approved values only)
                                                + taken taps. No pharmacist id, no audit trail.

Nothing here exists before approval: every route needs an approved plan file, which only approve() writes.
Storage: JSON files under data/runtime/{doses,invites}/ next to the plans.
"""
from __future__ import annotations

import json
import re
import secrets
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from threading import Lock

from flask import Flask, abort, jsonify, request

SLOTS = ("morning", "afternoon", "evening", "night")
PLAN_ID = re.compile(r"^[A-Za-z0-9]{1,32}$")
INVITE = re.compile(r"^DD-[A-Z0-9]{6}$")
_INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"   # no 0/O, 1/I: easy to read out on a phone call
MAX_BATCH = 200

_lock = Lock()


class BadDose(ValueError):
    """A tap the plan does not allow. One tap -> 400; inside an offline batch -> listed under "rejected"."""


def _runtime() -> Path:
    # Read at call time so tests (and DAWAI_RUNTIME_DIR) can move it.
    from backend.api import app as core
    return core.RUNTIME


def _read(path: Path, default):
    if not path.is_file():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def _save(path: Path, data) -> None:
    from backend.api import app as core
    core._save(path, data)


def _plan_or_404(plan_id: str) -> dict:
    if not PLAN_ID.match(plan_id or ""):
        abort(404, "no approved plan with this id")
    from backend.api import qr_registry
    qr_registry.ensure_local(_runtime(), plan_id)
    plan = _read(_runtime() / "plans" / f"{plan_id}.json", None)
    if plan is None:
        abort(404, "no approved plan with this id")
    return plan


def _parse_day(value) -> date:
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        raise BadDose("day must be YYYY-MM-DD")


def _check_dose(plan: dict, item: dict, existing: list[dict]) -> dict:
    if not isinstance(item, dict):
        raise BadDose("each dose must be an object")
    try:
        med = int(item.get("med"))
    except (TypeError, ValueError):
        raise BadDose("med must be the medicine's position in the plan (0, 1, ...)")
    if not 0 <= med < len(plan["medicines"]):
        raise BadDose("no such medicine in this plan")
    m = plan["medicines"][med]
    slot = item.get("slot")
    if slot not in SLOTS:
        raise BadDose(f"slot must be one of {', '.join(SLOTS)}")
    if not m.get("as_needed") and not (m["dosage"].get(slot) or 0) > 0:
        raise BadDose("this medicine has no dose at that time")

    day = _parse_day(item.get("day"))
    start = datetime.fromisoformat(plan["start"]).date()
    last = start + timedelta(days=max(int(m.get("duration_days") or 0), 1))   # one spare day for time zones
    today = datetime.now(timezone.utc).date()
    if day < start - timedelta(days=1) or day > last or day > today + timedelta(days=1):
        raise BadDose("that day is outside this medicine's course")

    if m.get("as_needed") and m.get("max_per_day"):
        same_day = sum(1 for d in existing if d["med"] == med and d["day"] == day.isoformat())
        if same_day >= int(m["max_per_day"]):
            raise BadDose("maximum doses for the day already taken")

    taken_at = str(item.get("taken_at") or datetime.now(timezone.utc).isoformat(timespec="seconds"))
    return {"day": day.isoformat(), "med": med, "slot": slot, "taken_at": taken_at}


def _doses_path(plan_id: str) -> Path:
    return _runtime() / "doses" / f"{plan_id}.json"


def _caregiver_view(plan_id: str) -> dict:
    plan = _plan_or_404(plan_id)
    approved = _read(_runtime() / "approved" / f"{plan_id}.json", None)
    if approved is None:
        abort(404, "no approved plan with this id")
    meds = []
    for n, (p, a) in enumerate(zip(plan["medicines"], approved["medicines"])):
        meds.append({
            "index": n,
            "name": a["medicine_name"],
            "look": p["look"],
            "form": p["form"],
            "dose_unit": p["dose_unit"],
            "dosage": p["dosage"],
            "food_relation": p["food_relation"],
            "duration_days": p["duration_days"],
            "as_needed": p["as_needed"],
            "max_per_day": p["max_per_day"],
        })
    return {"plan_id": plan_id, "language": plan["language"], "start": plan["start"], "medicines": meds,
            "visual": plan.get("visual"), "doses": _read(_doses_path(plan_id), [])}


def register_companion(app: Flask) -> None:

    @app.get("/api/plans/<plan_id>/doses")
    def list_doses(plan_id):
        _plan_or_404(plan_id)
        return jsonify({"plan_id": plan_id, "doses": _read(_doses_path(plan_id), [])})

    @app.post("/api/plans/<plan_id>/doses")
    def add_doses(plan_id):
        plan = _plan_or_404(plan_id)
        body = request.get_json(silent=True)
        if not isinstance(body, dict):
            abort(400, "send a JSON body")
        batch = isinstance(body.get("doses"), list)
        items = body["doses"] if batch else [body]
        if len(items) > MAX_BATCH:
            abort(400, f"send at most {MAX_BATCH} doses at a time")
        added, rejected = 0, []
        with _lock:
            doses = _read(_doses_path(plan_id), [])
            seen = {(d["day"], d["med"], d["slot"]) for d in doses}
            for n, item in enumerate(items):
                try:
                    d = _check_dose(plan, item, doses)
                except BadDose as e:
                    if not batch:
                        abort(400, str(e))
                    rejected.append({"index": n, "error": str(e)})   # an old offline tap must not block the rest
                    continue
                key = (d["day"], d["med"], d["slot"])
                if key in seen:
                    continue                      # already recorded: never a second dose
                seen.add(key)
                doses.append(d)
                added += 1
            if added:
                _save(_doses_path(plan_id), doses)
        return jsonify({"plan_id": plan_id, "added": added, "rejected": rejected, "doses": doses}), (201 if added else 200)

    @app.post("/api/plans/<plan_id>/caregiver-invite")
    def caregiver_invite(plan_id):
        _plan_or_404(plan_id)
        by_plan = _runtime() / "invites" / "by_plan" / f"{plan_id}.json"
        with _lock:
            rec = _read(by_plan, None)
            if rec is None:
                code = "DD-" + "".join(secrets.choice(_INVITE_ALPHABET) for _ in range(6))
                rec = {"invite_code": code, "plan_id": plan_id,
                       "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
                _save(_runtime() / "invites" / f"{code}.json", rec)
                _save(by_plan, rec)
        return jsonify({"invite_code": rec["invite_code"]})

    @app.get("/api/caregiver/<code>")
    def caregiver(code):
        code = (code or "").strip().upper()
        if not INVITE.match(code):
            abort(404, "invite code not recognised")
        rec = _read(_runtime() / "invites" / f"{code}.json", None)
        if rec is None:
            abort(404, "invite code not recognised")
        out = _caregiver_view(rec["plan_id"])
        out["invite_code"] = code
        return jsonify(out)
