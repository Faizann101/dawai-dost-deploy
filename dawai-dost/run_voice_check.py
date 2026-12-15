"""ElevenLabs check: prints what the backend will use (never the key), then makes ONE short clip per
language and says exactly what went wrong and how to fix it.

    python run_voice_check.py            (uses about 30 characters of ElevenLabs credit)
    python run_voice_check.py --no-call  (config and server checks only)
"""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

from dotenv import dotenv_values, load_dotenv

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(errors="replace")   # Windows consoles: never crash on a non-ASCII error message
    except AttributeError:
        pass
HERE = Path(__file__).resolve().parent
os.chdir(HERE)
sys.path.insert(0, str(HERE))
ENV_FILE = HERE / ".env"
VOICE_VARS = ("ELEVENLABS_API_KEY", "ELEVENLABS_MODEL", "ELEVENLABS_VOICE_EN", "ELEVENLABS_VOICE_HI",
              "ELEVENLABS_BASE", "DAWAI_TTS_STUB", "DAWAI_LANGUAGES")
SAMPLE = {"en": "Test. One tablet in the morning.", "hi": "जाँच। सुबह एक गोली।"}
ok = True


def line(mark, text):
    global ok
    ok = ok and mark != "FAIL"
    print(f"[{mark}] {text}")


print(f"Folder: {HERE}")
print(f"Python: {sys.version.split()[0]}")

# 1. Is this the new code?
try:
    from backend.voice import tts
    build = getattr(tts, "BUILD", None)
    if build and (HERE / "backend" / "gate" / "name_check.py").is_file():
        line("OK", f"code version: {build}")
    else:
        line("FAIL", "this folder has the OLD code. Unzip the newest dawai-dost-icons-voice.zip and run from that folder.")
        sys.exit(1)
except Exception as e:   # noqa: BLE001
    line("FAIL", f"cannot import the backend ({e}). Run this from the dawai-dost folder: cd ...\\dawai-dost")
    sys.exit(1)

# 2. .env and the shell: which value wins
file_vals = dotenv_values(ENV_FILE) if ENV_FILE.is_file() else {}
line("OK" if ENV_FILE.is_file() else "FAIL", f".env {'found' if ENV_FILE.is_file() else 'NOT found'} at {ENV_FILE}")
if not ENV_FILE.is_file():
    near = [f.name for f in HERE.iterdir() if "env" in f.name.lower() and f.name != ".env.example"]
    for n in near:
        print(f"      found a file named {n!r} instead (Windows hides extensions; Notepad adds .txt)")
    if near:
        print(f"      Fix:  Rename-Item {near[0]!r} .env      (then run this again)")
    elif ENV_FILE.exists():
        print("      .env exists but is not a normal file (a folder?)")
shell = {k: os.environ[k] for k in VOICE_VARS if k in os.environ}
load_dotenv(ENV_FILE)      # same as run_api.py: a value already set in the shell wins over .env
for k in VOICE_VARS:
    v = os.environ.get(k)
    src = "shell (overrides .env!)" if k in shell else ".env" if k in file_vals else "default"
    if k == "ELEVENLABS_API_KEY":
        shown = f"set, {len(v.strip())} characters" if v and v.strip() else "NOT set"
        if v and v != v.strip():
            line("FAIL", "ELEVENLABS_API_KEY has spaces or quotes around it in .env: remove them")
    else:
        shown = v if v is not None else "(unset)"
    print(f"      {k} = {shown}   [{src}]")
for k in shell:
    if k.startswith("ELEVENLABS") or k == "DAWAI_TTS_STUB":
        line("WARN", f"{k} is set in this PowerShell window, so .env is ignored for it. Clear it:  Remove-Item Env:{k}")

cfg = tts.config()
if cfg["stub"]:
    line("FAIL", "DAWAI_TTS_STUB=1: the app plays a test tone, not ElevenLabs. Set DAWAI_TTS_STUB=0 or remove it.")
if not cfg["live"] and not cfg["stub"]:
    line("FAIL", "no ElevenLabs key: add ELEVENLABS_API_KEY=... to .env")
for lang, vid in cfg["voices"].items():
    if vid in tts.LIBRARY_VOICES.values():
        line("WARN", f"{lang} voice {vid} is a voice-LIBRARY voice: free plans get 402 paid_plan_required. "
                     f"Delete ELEVENLABS_VOICE_{lang.upper()} from .env to use the default voice.")


def call(method, path, body=None, accept="application/json"):
    req = urllib.request.Request(cfg["base"] + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"xi-api-key": os.environ.get("ELEVENLABS_API_KEY", "").strip(),
                                          "Content-Type": "application/json", "Accept": accept})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.status, r.read()


def explain(e):
    if isinstance(e, urllib.error.HTTPError):
        reason, msg = tts._parse_error(e.code, e.read()[:1000].decode("utf-8", "replace"))
        return f"HTTP {e.code} {reason}: {msg}", tts.HINTS.get(reason, "")
    if isinstance(e, urllib.error.URLError):
        r = str(e.reason)
        hint = tts.HINTS["unreachable"]
        if "CERTIFICATE" in r.upper():
            hint = "TLS certificate check failed (antivirus or office proxy). Try another network, or: pip install --upgrade certifi"
        return f"cannot reach {cfg['base']}: {r}", hint
    return repr(e), ""


# 3. ElevenLabs itself
if cfg["live"] and "--no-call" not in sys.argv:
    for lang, vid in cfg["voices"].items():
        try:
            st, raw = call("GET", f"/v1/voices/{vid}")
            v = json.loads(raw)
            print(f"      {lang} voice {vid}: {v.get('name')} (category {v.get('category')})")
        except Exception as e:   # noqa: BLE001  (needs the Voices read permission; not fatal)
            msg, hint = explain(e)
            line("WARN", f"could not look up {lang} voice {vid}: {msg}" + (f"\n       Fix: {hint}" if hint else ""))
    for lang, text in SAMPLE.items():
        try:
            audio = tts._elevenlabs(text, lang, False, cfg)
            line("OK" if len(audio) > 1000 else "FAIL", f"{lang}: ElevenLabs returned {len(audio)} bytes of audio")
        except tts.TTSError as e:
            line("FAIL", f"{lang}: {e}" + (f"\n       Fix: {tts.HINTS[e.reason]}" if e.reason in tts.HINTS else ""))

# 4. The running server (the one the browser talks to)
try:
    with urllib.request.urlopen("http://127.0.0.1:5000/api/voice/status", timeout=3) as r:
        s = json.load(r)
    if s.get("build") != tts.BUILD:
        line("FAIL", f"the API on port 5000 is an OLDER build ({s.get('build', 'no build id')}, folder {s.get('folder', '?')}). "
                     "Close every old run_api.py window, then start it from this folder.")
    elif Path(s.get("folder", "")) != HERE:
        line("FAIL", f"the API on port 5000 runs from another folder: {s.get('folder')}")
    else:
        line("OK", f"API on port 5000: pid {s['pid']}, {'ElevenLabs key set' if s['live'] else 'NO key'}, voices {s['voices']}")
        if s["voices"] != cfg["voices"]:
            line("FAIL", "the running API uses different voices than .env now says: restart run_api.py")
except OSError:
    line("WARN", "no API on port 5000 right now (start it with: python run_api.py)")

print("\nAll good: ElevenLabs works with this setup." if ok else "\nFix the [FAIL] lines above, then run this again.")
sys.exit(0 if ok else 1)
