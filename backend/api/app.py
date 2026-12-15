"""
Dawai Dost web API (Flask). What the pharmacist and patient screens call.

Pharmacist (verify, M5):
  POST /api/prescriptions                 multipart "image" -> run the pipeline, open a review
       ?replay=6                          no upload, no API calls: recorded Gemini runs + typed transcript (UI work)
  GET  /api/prescriptions/<rid>           gate result + review state (pending items, problems, can_approve)
  GET  /api/prescriptions/<rid>/image     the uploaded photo, for the evidence crops
  POST /api/prescriptions/<rid>/decide    {"line_index", "field", "value"} or {"line_index", "field", "use_reader"}
  POST /api/prescriptions/<rid>/acknowledge {"line_index"}
  POST /api/prescriptions/<rid>/remove    {"line_index", "reason"}
  POST /api/prescriptions/<rid>/approve   {"pharmacist_id", "language"} -> {"plan_id"}

Patient (zero-text plan, M7):
  GET  /api/plans/<plan_id>               the approved plan WITHOUT any text: no medicine names, no
                                          source lines, no reasons. Colour/shape index, slots, food,
                                          days, as-needed. The patient page renders icons only.

Nothing reaches /api/plans before the pharmacist approves (the plan id only exists after approve()).
Storage: JSON files under data/runtime/ (Supabase later). Run: python run_api.py
"""
from __future__ import annotations

import json
import os
import secrets
import sys
import tempfile
from pathlib import Path
from threading import Lock

from flask import Flask, abort, jsonify, redirect, request, send_file

from backend.gate.agreement import READERS, run_gate
from backend.gate.review import ReviewError, ReviewSession
from backend.api import qr_registry
from backend.gate.name_check import name_warnings, unit_warnings

ROOT = Path(__file__).resolve().parents[2]
RUNTIME = Path(os.getenv("DAWAI_RUNTIME_DIR", ROOT / "data" / "runtime"))
SUPPORTED_LANGUAGES = {"en", "hi"}     # patient plan + voice languages (Tamil dropped 2026-12-15)
ALLOWED_LANGUAGES = set(filter(None, os.getenv("DAWAI_LANGUAGES", "en,hi").split(","))) & SUPPORTED_LANGUAGES \
    or SUPPORTED_LANGUAGES
MAX_UPLOAD = 10 * 1024 * 1024
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".heic", ".heif"}

# One colour + one shape per medicine, so medicines differ in greyscale too (A8). Source: backend/visual/looks.json.
from backend.visual import full_visual, look_for, looks as _looks, plan_visual  # noqa: E402

MEDICINE_LOOKS = [{"colour": l["colour"], "shape": l["shape"]} for l in _looks()]

_sessions: dict[str, ReviewSession] = {}
_lock = Lock()


def _new_id(n: int = 8) -> str:
    return secrets.token_urlsafe(n)[:n].replace("-", "x").replace("_", "y")


def _save(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    tmp.replace(path)


def _session(rid: str) -> ReviewSession:
    s = _sessions.get(rid)
    if s is None:
        abort(404, "no such prescription review")
    return s


def _state(rid: str, s: ReviewSession, extras: dict | None = None) -> dict:
    out = {
        "review_id": rid,
        "gate": s.gate.to_dict(),
        "pending_fields": [{"line_index": i, "field": f} for i, f in s.pending_fields()],
        "pending_acknowledgements": s.pending_acknowledgements(),
        "decisions": [d.__dict__ for d in s.decisions.values()],
        "removed_lines": s.removed,
        "problems": s.problems(),
        "can_approve": s.can_approve() and s.approved is None,
        "approved": s.approved is not None,
        "plan_id": (s.approved or {}).get("plan_id"),
        "approved_plan": s.approved,          # pharmacist view of the approved plan (has names); patients use /api/plans
        "languages": sorted(ALLOWED_LANGUAGES),
        "looks": MEDICINE_LOOKS,              # colour + shape by position, same as the approved plan
        "name_warnings": _name_warnings(s),   # why a name may hold part of the directions (shown, never fixed)
    }
    if extras:
        out.update(extras)
    return out


def _name_warnings(s: ReviewSession) -> dict:
    """{line_index: {"value": current name or None, "current": [...], "readers": {reader: [...]}}} for lines with a warning."""
    out = {}
    for l in s.gate.lines:
        if l.line_index in s.removed:
            continue
        cur = s.current_value(l.line_index, "medicine_name")
        votes = l.get("medicine_name").votes or {}
        readers = {r: w for r, v in votes.items() if (w := name_warnings(v))}
        unit = unit_warnings(cur, s.current_value(l.line_index, "form"), s.current_value(l.line_index, "dose_unit"))
        if name_warnings(cur) or readers or unit:
            out[l.line_index] = {"value": cur, "current": name_warnings(cur), "readers": readers, "unit": unit}
    return out


def patient_plan(approved: dict) -> dict:
    """The approved plan with every piece of text removed. This is all the patient page ever gets."""
    meds = []
    for n, m in enumerate(approved["medicines"]):
        meds.append({
            "look": approved.get("looks", [None] * (n + 1))[n] or look_for(n),   # colour, shape, token_svg
            "form": m["form"],                    # picks the pill / bottle icon
            "dose_unit": m["dose_unit"],
            "dosage": m["dosage"],                # numbers become dots on the page, never digits
            "as_needed": m["as_needed"],
            "max_per_day": m["max_per_day"],
            "food_relation": m["food_relation"],
            "duration_days": m["duration_days"],
            "audio_key": f"{approved['plan_id']}_{n}",   # voice clip per medicine (ElevenLabs, later)
        })
    return {"plan_id": approved["plan_id"], "language": approved["language"],
            "start": approved["approved_at"], "medicines": meds,
            "visual": approved.get("visual") or plan_visual(approved["medicines"])}   # the icons, stored in the plan


def _replay(n: str):
    """Recorded Gemini runs + typed transcript: lets the screens be built with no API calls or keys."""
    from backend.adaption.reader import ReaderResult
    from backend.pipeline import text_readers
    from backend.schemas.prescription_schema import ReaderOutput
    from backend.transcript.model import Transcript

    tpath = ROOT / f"tests/fixtures/transcripts/image_{n}.json"
    if not tpath.is_file():
        abort(404, f"no replay data for image {n}")
    gemini = []
    for r in (1, 2, 3):
        d = json.loads((ROOT / f"live_outputs/all_6_images/image_{n}/run{r}.json").read_text(encoding="utf-8"))
        ok = d["status"] == "ok"
        gemini.append(ReaderResult("gemini", f"gemini_run{r}", "ok" if ok else "error", source="recorded",
                                   output=ReaderOutput.model_validate(d["output"]) if ok else None,
                                   model=d.get("model")))
    transcript = Transcript.from_dict(json.loads(tpath.read_text(encoding="utf-8")))
    required = ("gemini", "rules_parser") if request.args.get("without_adaption") else READERS
    gate = run_gate(gemini + text_readers(transcript), required=required)
    image = ROOT / f"test_images/{n}.png"
    return gate, {"mode": "replay", "transcript": transcript.to_dict()}, (image if image.is_file() else None)


_ping_cache: dict[str, tuple[float, bool]] = {}


def _model_reachable(base: str) -> bool:
    """Is the live Adaption server answering? Cached for 30 s so the badge never hammers it."""
    import time
    import urllib.error
    import urllib.request
    hit = _ping_cache.get(base)
    if hit and time.time() - hit[0] < 30:
        return hit[1]
    try:
        with urllib.request.urlopen(base.rstrip("/") + "/health", timeout=5) as r:  # noqa: S310
            ok = r.status == 200
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        ok = False
    _ping_cache[base] = (time.time(), ok)
    return ok


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD

    @app.after_request
    def cors(resp):
        resp.headers["Access-Control-Allow-Origin"] = os.getenv("DAWAI_ALLOW_ORIGIN", "*")
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        return resp

    @app.errorhandler(ReviewError)
    def review_error(e):
        return jsonify({"error": str(e)}), 400

    @app.errorhandler(400)
    @app.errorhandler(404)
    @app.errorhandler(413)
    def http_error(e):
        return jsonify({"error": getattr(e, "description", str(e))}), e.code

    @app.get("/api/health")
    def health():
        return {"ok": True}

    @app.get("/api/visual")
    def visual():
        """The shared icon set (same icons an approved plan stores), for screens before approval."""
        resp = jsonify(full_visual())
        resp.headers["Cache-Control"] = "public, max-age=3600"
        return resp

    @app.get("/api/demo/<name>")
    def demo_image(name):
        """The synthetic SAMPLE prescriptions, so the website can offer them as one-click examples."""
        if name not in {"demo_1", "demo_2", "demo_3"}:
            abort(404, "no such demo prescription")
        return send_file(ROOT / "test_images" / f"{name}.png", mimetype="image/png")

    @app.post("/api/prescriptions")
    def create():
        rid = _new_id()
        if request.args.get("replay"):
            gate, extras, image = _replay(request.args["replay"])
        else:
            f = request.files.get("image")
            if f is None or not f.filename:
                abort(400, "upload the prescription photo as form field 'image'")
            ext = Path(f.filename).suffix.lower()
            if ext not in IMAGE_TYPES:
                abort(400, f"image type {ext or '?'} not supported")
            image = RUNTIME / "images" / f"{rid}{ext}"
            image.parent.mkdir(parents=True, exist_ok=True)
            f.save(image)
            from backend.ids import prescription_id_for
            from backend.pipeline import run
            required = ("gemini", "rules_parser") if request.args.get("without_adaption") else READERS
            gate, extras = run(str(image), prescription_id_for(str(image)), required=required)
            extras["mode"] = "live"
        s = ReviewSession(gate)
        s.image_path = str(image) if image else None
        s.extras = extras
        with _lock:
            _sessions[rid] = s
        _save(RUNTIME / "reviews" / f"{rid}.json", _state(rid, s, extras))
        return jsonify(_state(rid, s, extras)), 201

    @app.get("/api/prescriptions/<rid>")
    def get_review(rid):
        s = _session(rid)
        return jsonify(_state(rid, s, getattr(s, "extras", None)))

    @app.get("/api/prescriptions/<rid>/image")
    def image(rid):
        s = _session(rid)
        if not getattr(s, "image_path", None):
            abort(404, "no image for this review")
        return send_file(s.image_path)

    def _body():
        b = request.get_json(silent=True)
        if not isinstance(b, dict):
            abort(400, "send a JSON body")
        return b

    @app.post("/api/prescriptions/<rid>/decide")
    def decide(rid):
        s, b = _session(rid), _body()
        with _lock:
            s.decide(int(b["line_index"]), b["field"], value=b.get("value"), use_reader=b.get("use_reader"),
                     note=b.get("note"))
        return jsonify(_state(rid, s))

    @app.post("/api/prescriptions/<rid>/acknowledge")
    def acknowledge(rid):
        s, b = _session(rid), _body()
        with _lock:
            s.acknowledge(int(b["line_index"]))
        return jsonify(_state(rid, s))

    @app.post("/api/prescriptions/<rid>/remove")
    def remove(rid):
        s, b = _session(rid), _body()
        with _lock:
            s.remove_line(int(b["line_index"]), b.get("reason", ""))
        return jsonify(_state(rid, s))

    @app.post("/api/prescriptions/<rid>/approve")
    def approve(rid):
        s, b = _session(rid), _body()
        with _lock:
            if s.approved is not None:
                abort(400, "already approved")
            approved = s.approve(b.get("pharmacist_id", ""), b.get("language", ""), ALLOWED_LANGUAGES)
            approved["plan_id"] = qr_registry.new_token()   # unguessable; also the QR's id
            approved["review_id"] = rid
            # The icons are fixed at approval and travel with the plan: every app draws exactly these.
            approved["looks"] = [look_for(n) for n in range(len(approved["medicines"]))]
            approved["visual"] = plan_visual(approved["medicines"])
        try:
            link = qr_registry.register(RUNTIME, approved["plan_id"], rid)          # the QR, stored in the database
        except qr_registry.StoreError as e:
            s.approved = None                                                       # nothing half-approved
            print(f"[qr] could not store the QR id: {e}", file=sys.stderr, flush=True)
            abort(503, f"Approval not saved: the QR database is unavailable. {e}")
        approved["qr_url"] = link["url"]
        _save(RUNTIME / "approved" / f"{approved['plan_id']}.json", approved)       # pharmacist record (has names)
        _save(RUNTIME / "plans" / f"{approved['plan_id']}.json", patient_plan(approved))  # patient view (no text)
        try:
            qr_registry.save_plan(approved["plan_id"], patient_plan(approved), approved)  # survives restarts
        except qr_registry.StoreError as e:
            print(f"[qr] plan kept locally only (Supabase: {e})", file=sys.stderr, flush=True)
        _save(RUNTIME / "reviews" / f"{rid}.json", _state(rid, s))
        # ElevenLabs audio in the patient's language, made now so the first tap plays at once.
        from backend.api.voice_routes import approved_scripts
        from backend.voice import tts
        tts.pregenerate([(t, approved["language"]) for t in approved_scripts(approved, approved["language"])])
        return jsonify({"plan_id": approved["plan_id"], "qr_url": approved["qr_url"], "review": _state(rid, s)})

    @app.get("/api/plans/<plan_id>")
    def plan(plan_id):
        path = RUNTIME / "plans" / f"{Path(plan_id).name}.json"
        qr_registry.ensure_local(RUNTIME, plan_id)
        try:
            link = qr_registry.lookup(RUNTIME, plan_id)
        except qr_registry.StoreError as e:
            abort(503, str(e))
        if link and link["revoked"]:
            abort(410, "this QR code was withdrawn by the pharmacy")
        if not path.is_file() or (not link and qr_registry.TOKEN.match(plan_id)):
            abort(404, "no approved plan with this id")
        return jsonify(json.loads(path.read_text(encoding="utf-8")))

    @app.get("/api/qr/<token>")
    def qr_link(token):
        """Pharmacist view of one QR: where it points and when it was made (no patient data)."""
        try:
            link = qr_registry.lookup(RUNTIME, token)
        except qr_registry.StoreError as e:
            abort(503, str(e))
        if not link:
            abort(404, "unknown QR code")
        return {k: link[k] for k in ("token", "url", "created_at", "revoked")}

    @app.get("/api/network")
    def network():
        """Where a phone on the same Wi-Fi finds the patient app (used for the QR)."""
        return {"lan_ip": qr_registry.lan_ip(), "patient_app": qr_registry.patient_app_base(),
                "qr_store": qr_registry.store_name()}

    # ---- Adaption live model: the Colab GPU registers its (changing) tunnel address here.
    # Protected by ADAPTION_API_KEY, the same shared password the backend sends to the model server.
    @app.get("/api/adaption")
    def adaption_status():
        base = os.getenv("ADAPTION_API_BASE")
        configured = bool(base and os.getenv("ADAPTION_API_KEY"))
        return {"live_configured": configured, "reachable": configured and _model_reachable(base)}

    @app.post("/api/adaption")
    def adaption_register():
        key = os.getenv("ADAPTION_API_KEY", "")
        given = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
        if not key or not secrets.compare_digest(given, key):
            abort(403, "wrong or missing key")
        base = str((request.get_json(silent=True) or {}).get("base", "")).strip()
        if base and not base.startswith("https://"):
            abort(400, "base must be an https:// address")
        if base:
            os.environ["ADAPTION_API_BASE"] = base
        else:
            os.environ.pop("ADAPTION_API_BASE", None)   # empty base = switch live Adaption off
        return {"live_configured": bool(base)}

    # ---- Standalone patient app + caregiver app: taken taps and caregiver invites (companion.py).
    from backend.api.companion import register_companion
    register_companion(app)
    from backend.api.voice_routes import register_voice
    register_voice(app)

    # ---- The built website (frontend/dist), so one server gives one public address.
    dist = Path(os.getenv("DAWAI_FRONTEND_DIST", ROOT / "frontend" / "dist")).resolve()

    @app.get("/")
    @app.get("/<path:asset>")
    def website(asset: str = ""):
        if asset.startswith("api/"):
            abort(404)
        # The patient and caregiver apps, built next to the pharmacist site: /patient/ and /caregiver/.
        root = dist
        for prefix, env, folder in (("patient", "DAWAI_PATIENT_DIST", "patient-dist"),
                                    ("caregiver", "DAWAI_CAREGIVER_DIST", "caregiver-dist")):
            if asset == prefix:
                return redirect(f"/{prefix}/" + (f"?{request.query_string.decode()}" if request.query_string else ""))
            if asset.startswith(prefix + "/"):
                root = Path(os.getenv(env, ROOT / "frontend" / folder)).resolve()
                asset = asset[len(prefix) + 1:]
                break
        if not (root / "index.html").is_file():
            abort(404)
        target = (root / asset).resolve()
        if asset and target.is_file() and target.is_relative_to(root):
            resp = send_file(target)
            if target.name == "sw.js":
                resp.headers["Cache-Control"] = "no-cache"      # phones pick up a new service worker
            return resp
        return send_file(root / "index.html")

    return app
