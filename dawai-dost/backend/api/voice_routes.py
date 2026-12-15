"""
Voice (ElevenLabs) routes. Every sentence comes from backend/voice/templates.py filled with
pharmacist-approved values; nothing a reader produced is ever spoken unless the pharmacist decided it.

Pharmacist (preview, before or after approval):
  GET /api/voice/status                                     configured? live or stub? voices, template review status
  GET /api/prescriptions/<rid>/voice?lang=hi                the script per medicine (text shown to the pharmacist)
  GET /api/prescriptions/<rid>/voice/<line_index>?lang=hi   the audio. Refused while that medicine still has
                                                            fields to review or was removed.
Patient + caregiver (approved plans only):
  GET /api/plans/<plan_id>/voice                            which languages/medicines have audio (no text)
  GET /api/plans/<plan_id>/voice/<n>?lang=hi&slow=1         the audio for the n-th medicine of the plan
"""
from __future__ import annotations

import os

import json
from pathlib import Path

from flask import Flask, abort, jsonify, request, send_file

from backend.voice import templates, tts


def _runtime() -> Path:
    from backend.api import app as core
    return core.RUNTIME


def _lang(default: str | None = None) -> str:
    lang = request.args.get("lang") or default
    if lang not in templates.LANGUAGES:
        abort(400, f"lang must be one of {', '.join(templates.LANGUAGES)}")
    return lang


def _send(text: str, lang: str):
    slow = request.args.get("slow") in ("1", "true")
    try:
        path, mime = tts.audio_for(text, lang, slow=slow)
    except tts.NotConfigured as e:
        return jsonify({"error": str(e), "reason": e.reason, "fallback": "browser_speech"}), 503
    except tts.TTSError as e:
        tts.log_error(e, f"making {lang} audio for {request.path}")
        return jsonify({"error": str(e), "reason": e.reason, "hint": tts.HINTS.get(e.reason, ""),
                        "fallback": "browser_speech"}), 502
    resp = send_file(path, mimetype=mime, max_age=0)
    resp.headers["Cache-Control"] = "private, max-age=86400"   # same text -> same file; safe to keep offline
    return resp


def _review_medicine(s, line_index: int) -> dict:
    """The pharmacist's current values for one line (what approve() would store), or 409 if not decided yet."""
    from backend.gate.agreement import FIELD_IDS, SLOTS
    if s.approved:
        for m in s.approved["medicines"]:
            if m["line_index"] == line_index:
                return m
        abort(404, "that medicine is not in the approved plan")
    if line_index in s.removed:
        abort(409, "that medicine was removed from the plan")
    if not any(l.line_index == line_index for l in s.gate.lines):
        abort(404, "no such medicine line")
    if any(i == line_index for i, _ in s.pending_fields()):
        abort(409, "review every field of this medicine before previewing its voice")
    v = {f: s.current_value(line_index, f) for f in FIELD_IDS}
    return {"line_index": line_index, "medicine_name": v["medicine_name"], "form": v["form"],
            "dose_unit": v["dose_unit"], "dosage": {x: v[f"dosage.{x}"] for x in SLOTS},
            "food_relation": v["food_relation"], "duration_days": v["duration_days"],
            "as_needed": v["as_needed"], "max_per_day": v["max_per_day"]}


def _approved(plan_id: str) -> dict:
    from backend.api.companion import PLAN_ID
    if not PLAN_ID.match(plan_id or ""):
        abort(404, "no approved plan with this id")
    from backend.api import qr_registry
    qr_registry.ensure_local(_runtime(), plan_id)
    path = _runtime() / "approved" / f"{plan_id}.json"
    if not path.is_file():
        abort(404, "no approved plan with this id")
    return json.loads(path.read_text(encoding="utf-8"))


def approved_scripts(approved: dict, lang: str) -> list[str]:
    return [templates.script(m, lang) for m in approved["medicines"]]


def register_voice(app: Flask) -> None:
    from backend.api import app as core

    @app.get("/api/voice/status")
    def voice_status():
        cfg = tts.config()
        return {"build": tts.BUILD, "pid": os.getpid(), "folder": str(core.ROOT),
                "configured": cfg["configured"], "live": cfg["live"], "stub": cfg["stub"], "model": cfg["model"],
                "voices": cfg["voices"], "languages": list(templates.LANGUAGES),
                "template_version": templates.TEMPLATE_VERSION, "template_status": templates.TEMPLATE_STATUS}

    @app.get("/api/prescriptions/<rid>/voice")
    def review_scripts(rid):
        s = core._session(rid)
        lang = _lang((s.approved or {}).get("language") or "hi")
        out = []
        for l in s.gate.lines:
            i = l.line_index
            if i in s.removed:
                continue
            pending = any(j == i for j, _ in s.pending_fields()) and not s.approved
            text = None if pending else templates.script(_review_medicine(s, i), lang)
            out.append({"line_index": i, "ready": not pending, "text": text,
                        "audio_url": None if pending else f"/api/prescriptions/{rid}/voice/{i}?lang={lang}"})
        return jsonify({"language": lang, "configured": tts.config()["configured"], "medicines": out})

    @app.get("/api/prescriptions/<rid>/voice/<int:line_index>")
    def review_audio(rid, line_index):
        s = core._session(rid)
        lang = _lang((s.approved or {}).get("language") or "hi")
        return _send(templates.script(_review_medicine(s, line_index), lang), lang)

    @app.get("/api/plans/<plan_id>/voice")
    def plan_voice(plan_id):
        approved = _approved(plan_id)
        n = len(approved["medicines"])
        return jsonify({"plan_id": plan_id, "language": approved["language"], "configured": tts.config()["configured"],
                        "languages": list(templates.LANGUAGES),
                        "audio": [f"/api/plans/{plan_id}/voice/{k}" for k in range(n)]})

    @app.get("/api/plans/<plan_id>/voice/<int:n>")
    def plan_audio(plan_id, n):
        approved = _approved(plan_id)
        if not 0 <= n < len(approved["medicines"]):
            abort(404, "no such medicine in this plan")
        lang = _lang(approved["language"])
        return _send(templates.script(approved["medicines"][n], lang), lang)
