"""
ElevenLabs text-to-speech, called only from the backend (the key never reaches a browser).

.env:
  ELEVENLABS_API_KEY=...                  required for real audio
  ELEVENLABS_MODEL=eleven_multilingual_v2 (default; supports English and Hindi)
  ELEVENLABS_VOICE_EN / _HI              voice id per language (default: a premade voice that free plans may use;
                                          library voices need a paid plan, see LIBRARY_VOICES)
  ELEVENLABS_BASE=https://api.elevenlabs.io
  DAWAI_TTS_STUB=1                        no key / no network: a short generated tone instead (tests, demos)

Audio is stored under data/runtime/audio/, named by a hash of (text, language, voice, model, speed).
Any change to the approved instructions, the template, the voice or the model gives a new hash, so the
audio is regenerated; unchanged instructions reuse the stored file.
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import os
import struct
import sys
import threading
import urllib.error
import urllib.request
import wave
from pathlib import Path

# Defaults are an ElevenLabs default (premade) voice, which every plan, free included, may use through the
# API; eleven_multilingual_v2 speaks Hindi with it. On a paid plan, native voices from the
# voice library sound better: see LIBRARY_VOICES and set ELEVENLABS_VOICE_<LANG> in .env.
DEFAULT_VOICES = {
    "en": "EXAVITQu4vr4xnSDxMaL",   # "Sarah", premade: mature, reassuring
    "hi": "EXAVITQu4vr4xnSDxMaL",
}
LIBRARY_VOICES = {                  # paid plans only ("Free users cannot use library voices via the API")
    "en": "stK1hKAoX4FWUXUO9LMP",   # "Maya", calm Indian English
    "hi": "BSRir8EZIt8dw8tYkSra",   # "Rimi", calm, clear Hindi
}
SLOW_SPEED = 0.8
BUILD = "icons-voice v5 (2026-12-15)"   # shown by run_api.py, /api/voice/status and run_voice_check.py

_locks: dict[str, threading.Lock] = {}
_locks_guard = threading.Lock()


class TTSError(RuntimeError):
    """reason: a short code the pharmacist screen turns into an honest label."""
    def __init__(self, message: str, reason: str = "error"):
        super().__init__(message)
        self.reason = reason


# ElevenLabs error codes -> what to tell the pharmacist (and the terminal).
HINTS = {
    "paid_plan_required": "This ElevenLabs plan cannot use library voices through the API. Set ELEVENLABS_VOICE_<LANG> "
                          "to a default (premade) voice or your own voice, or upgrade the plan.",
    "voice_not_found": "ElevenLabs does not know this voice id. Add the voice to My Voices or change ELEVENLABS_VOICE_<LANG>.",
    "quota_exceeded": "The ElevenLabs account is out of credits.",
    "invalid_api_key": "ElevenLabs rejected the API key. Check ELEVENLABS_API_KEY in .env.",
    "missing_permissions": "The API key is restricted and lacks the Text to Speech permission. In ElevenLabs > "
                           "Developers > API keys, edit the key and allow Text to Speech (and Voices: read).",
    "unreachable": "The server could not reach api.elevenlabs.io (network, proxy or firewall).",
}


class NotConfigured(TTSError):
    def __init__(self, message: str):
        super().__init__(message, "not_configured")


def config() -> dict:
    key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    stub = os.getenv("DAWAI_TTS_STUB", "") == "1"
    return {
        "configured": bool(key) or stub,
        "live": bool(key) and not stub,
        "stub": stub,
        "model": os.getenv("ELEVENLABS_MODEL", "eleven_multilingual_v2"),
        "voices": {l: os.getenv(f"ELEVENLABS_VOICE_{l.upper()}", v) for l, v in DEFAULT_VOICES.items()},
        "base": os.getenv("ELEVENLABS_BASE", "https://api.elevenlabs.io").rstrip("/"),
    }


def _audio_dir() -> Path:
    from backend.api import app as core
    return core.RUNTIME / "audio"


def _key(text: str, lang: str, slow: bool, cfg: dict) -> str:
    mode = "stub" if cfg["stub"] else "live"
    raw = json.dumps([text, lang, cfg["voices"].get(lang), cfg["model"], SLOW_SPEED if slow else 1.0, mode],
                     ensure_ascii=False)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def _stub_audio(text: str) -> bytes:
    """A soft two-note chime, longer for longer text. WAV, no dependencies."""
    rate, secs = 16000, min(4.0, 0.6 + len(text) / 60)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        frames = bytearray()
        for i in range(int(rate * secs)):
            f = 660 if (i // (rate // 2)) % 2 == 0 else 880
            env = min(1.0, i / 800) * max(0.0, 1 - i / (rate * secs))
            frames += struct.pack("<h", int(6000 * env * math.sin(2 * math.pi * f * i / rate)))
        w.writeframes(bytes(frames))
    return buf.getvalue()


def _elevenlabs(text: str, lang: str, slow: bool, cfg: dict) -> bytes:
    voice = cfg["voices"].get(lang)
    if not voice:
        raise TTSError(f"no voice configured for {lang}")
    body = {
        "text": text,
        "model_id": cfg["model"],
        "voice_settings": {"stability": 0.6, "similarity_boost": 0.8, "speed": SLOW_SPEED if slow else 1.0},
    }
    if not cfg["model"].startswith("eleven_multilingual_v2"):
        body["language_code"] = lang          # newer models take a language hint; multilingual_v2 does not
    req = urllib.request.Request(
        f"{cfg['base']}/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
        data=json.dumps(body).encode("utf-8"),
        headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json",
                 "Accept": "audio/mpeg"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raw = e.read()[:1000].decode("utf-8", "replace")
        reason, msg = _parse_error(e.code, raw)
        raise TTSError(f"ElevenLabs {e.code} {reason}: {msg} (voice {voice}, {lang})", reason) from None
    except urllib.error.URLError as e:
        raise TTSError(f"ElevenLabs unreachable: {e.reason}", "unreachable") from None


def _parse_error(code: int, raw: str) -> tuple[str, str]:
    """ElevenLabs sends {"detail": {"code"|"status": ..., "message": ...}} (or a plain string detail)."""
    reason, msg = {401: "invalid_api_key", 402: "payment_required", 404: "voice_not_found"}.get(code, "error"), raw
    try:
        d = json.loads(raw).get("detail")
        if isinstance(d, dict):
            reason = d.get("code") or d.get("status") or reason
            msg = d.get("message") or msg
        elif isinstance(d, str):
            msg = d
    except (ValueError, AttributeError):
        pass
    return str(reason), " ".join(str(msg).split())[:300]


def audio_for(text: str, lang: str, slow: bool = False) -> tuple[Path, str]:
    """Path + mimetype of the audio for this text, generating and storing it on first use."""
    cfg = config()
    if not cfg["configured"]:
        raise NotConfigured("ElevenLabs is not configured (set ELEVENLABS_API_KEY in .env)")
    key = _key(text, lang, slow, cfg)
    ext, mime = (".wav", "audio/wav") if cfg["stub"] else (".mp3", "audio/mpeg")
    path = _audio_dir() / f"{key}{ext}"
    if path.is_file():
        return path, mime
    with _locks_guard:
        lock = _locks.setdefault(key, threading.Lock())
    with lock:                                   # two players asking at once -> one ElevenLabs call
        if not path.is_file():
            data = _stub_audio(text) if cfg["stub"] else _elevenlabs(text, lang, slow, cfg)
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(ext + ".tmp")
            tmp.write_bytes(data)
            tmp.replace(path)
    return path, mime


def pregenerate(texts: list[tuple[str, str]]) -> threading.Thread | None:
    """Make the audio in the background right after approval, so the patient's first tap plays at once."""
    if not config()["configured"]:
        return None

    def run():
        for text, lang in texts:
            try:
                audio_for(text, lang)
            except TTSError as e:
                log_error(e, "pre-generating after approval")   # tried again when the clip is played
                break                                           # same cause for every clip: say it once

    t = threading.Thread(target=run, daemon=True)
    t.start()
    return t


def log_error(e: TTSError, where: str) -> None:
    """One clear line in the terminal running run_api.py. Never contains the API key."""
    hint = HINTS.get(getattr(e, "reason", ""), "")
    print(f"[voice] ElevenLabs failed while {where}: {e}" + (f"\n[voice] Fix: {hint}" if hint else ""),
          file=sys.stderr, flush=True)
