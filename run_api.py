"""Start the Dawai Dost API on port 5000 (see backend/api/app.py for the routes).

    python run_api.py              # reachable from phones on the same Wi-Fi (QR codes need this)
    PowerShell: $env:HOST="127.0.0.1"; python run_api.py     # this laptop only
Quick check with no API keys:  curl -X POST "http://localhost:5000/api/prescriptions?replay=6&without_adaption=1"
Voice problems:                python run_voice_check.py
"""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

from dotenv import load_dotenv

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")
from backend.api.app import create_app  # noqa: E402
from backend.voice import tts  # noqa: E402

host, port = os.getenv("HOST", "0.0.0.0"), int(os.getenv("PORT", "5000"))

# On Windows a second server can start on a port that is already taken, and the OLD one keeps
# answering the browser. Refuse to start if something already answers on this port.
try:
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/voice/status", timeout=2) as r:
        other = json.load(r)
    print(f"ERROR: another Dawai Dost API is already running on port {port} "
          f"(pid {other.get('pid', '?')}, {other.get('build', 'an older build')}, folder {other.get('folder', '?')}).\n"
          f"Close it first: Ctrl+C in its window, or  taskkill /PID {other.get('pid', '<pid>')} /F", file=sys.stderr)
    sys.exit(1)
except (urllib.error.HTTPError, ValueError):
    print(f"ERROR: something else is using port {port}. Find it with  netstat -ano | findstr :{port}", file=sys.stderr)
    sys.exit(1)
except OSError:
    pass   # nothing there: good

cfg = tts.config()
print(f"Dawai Dost API {tts.BUILD}  pid {os.getpid()}  folder {HERE}")
print(f"  voice: {'stub tone' if cfg['stub'] else 'ElevenLabs key set' if cfg['live'] else 'NO ElevenLabs key (browser voice only)'}"
      f", model {cfg['model']}, voices {cfg['voices']}")
from backend.api import qr_registry  # noqa: E402
print(f"  QR ids stored in: {'Supabase ' + qr_registry.supabase_config()[0] if qr_registry.supabase_config() else 'SQLite data/runtime/dawai.db (no SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env)'}")
deployed = os.getenv("PATIENT_APP_URL") or os.getenv("RENDER_EXTERNAL_URL")
print(f"  QR codes open: {qr_registry.patient_app_base()}?plan=<id>" + ("" if deployed else
      "   (phone and laptop on the same Wi-Fi; start the patient app with: cd dawai-patient; npm run dev)"))
create_app().run(host=host, port=port, debug=False, threaded=True)
