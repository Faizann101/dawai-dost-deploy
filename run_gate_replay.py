"""Agreement gate WITHOUT any API call: recorded Gemini runs + typed transcript.

Use it to build and demo the verify screen before the live pipeline is wired.
    python run_gate_replay.py 6            # image 6, Adaption unavailable (honest default)
    python run_gate_replay.py 6 --json     # full gate JSON for the frontend
    python run_gate_replay.py 6 --without-adaption   # DEV ONLY: four readers, marked reduced_gate

Reads live_outputs/all_6_images/image_N/run1-3.json and tests/fixtures/transcripts/image_N.json.
Adaption uses ADAPTION_MODE (default auto: live if configured, else precomputed, else unavailable).
"""
import json
import sys
from pathlib import Path

from backend.adaption.reader import ReaderResult
from backend.gate.agreement import READERS, run_gate
from backend.pipeline import text_readers
from backend.schemas.prescription_schema import ReaderOutput
from backend.transcript.model import Transcript

n = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].isdigit() else "6"
root = Path(__file__).resolve().parent
tpath = root / f"tests/fixtures/transcripts/image_{n}.json"
if not tpath.is_file():
    raise SystemExit(f"No typed transcript for image {n}: add {tpath.relative_to(root)}")

gemini = []
for r in (1, 2, 3):
    d = json.loads((root / f"live_outputs/all_6_images/image_{n}/run{r}.json").read_text(encoding="utf-8"))
    ok = d["status"] == "ok"
    gemini.append(ReaderResult("gemini", f"gemini_run{r}", "ok" if ok else "error", source="recorded",
                               output=ReaderOutput.model_validate(d["output"]) if ok else None,
                               model=d.get("model"), detail="" if ok else d["status"]))

transcript = Transcript.from_dict(json.loads(tpath.read_text(encoding="utf-8")))
required = ("gemini", "rules_parser") if "--without-adaption" in sys.argv else READERS
gate = run_gate(gemini + text_readers(transcript), required=required)
if gate.reduced:
    print("!! REDUCED GATE (development only): Adaption is not checked. Not the three-way demo.", file=sys.stderr)

if "--json" in sys.argv:
    print(json.dumps(gate.to_dict(), indent=2, ensure_ascii=False))
    raise SystemExit

print(f"{gate.prescription_id}: {gate.flagged_count} flagged, {gate.incomplete_count} incomplete fields; "
      f"red lines {[l.line_index for l in gate.lines if l.status == 'red']}")
for label, r in gate.readers.items():
    if label.startswith("_"):
        continue
    print(f"  {label:13} {r['status']:12} {r.get('source') or ''} {r.get('detail') or ''}")
for line in gate.lines:
    print(f"\nline {line.line_index} [{line.status.upper()}]  {line.source_lines.get('rules_parser') or ''}")
    for f in line.fields:
        mark = {"agree": "ok  ", "flag": "FLAG", "incomplete": "INC "}[f.status]
        print(f"  {mark} {f.field:17} {f.value if f.status == 'agree' else ''}")
        for reason in f.reasons:
            print(f"         - {reason}")
