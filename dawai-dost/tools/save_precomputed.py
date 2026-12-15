"""Save the LIVE fine-tune's answers for one demo prescription, as the precomputed backup.

    python tools/save_precomputed.py test_images/demo1.png
Needs GEMINI_API_KEY (for the transcription) and the running Adaption endpoint.
Writes backend/adaption/precomputed/rx_<stem>.json. Never edit these files by hand.
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.adaption.reader import PRECOMPUTED_DIR, read_live  # noqa: E402
from backend.ids import prescription_id_for  # noqa: E402
from backend.transcript.transcriber import transcribe_image  # noqa: E402

image = sys.argv[1] if len(sys.argv) > 1 else None
if not image:
    raise SystemExit("usage: python tools/save_precomputed.py <image>")
pid = prescription_id_for(image)

t = transcribe_image(image, pid)
if not t.ok:
    raise SystemExit(f"transcription failed: {t.detail}")
r = read_live(t.transcript)
if not r.ok or r.source != "live":
    raise SystemExit(f"Adaption endpoint did not answer: {r.detail}. Start the endpoint and check .env.")

data = r.output.model_dump(mode="json")
data["_meta"] = {"model": r.model, "made": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                 "how": f"python tools/save_precomputed.py {image}",
                 "transcript": t.transcript.to_dict(), "line_errors": r.line_errors}
PRECOMPUTED_DIR.mkdir(parents=True, exist_ok=True)
out = PRECOMPUTED_DIR / f"{pid}.json"
out.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"saved {out} ({len(data['medicines'])} lines, {len(r.line_errors)} lines the model answered badly)")
