"""Live steps 4-6 on one image: 3 Gemini runs + transcription + Adaption + Rules Parser -> gate.

    python run_pipeline.py test_images/6.png
    python run_pipeline.py test_images/6.png --without-adaption   # DEV ONLY, marked reduced_gate
Writes live_outputs/pipeline/<prescription_id>.json (gate result + transcript). Needs GEMINI_API_KEY.
"""
import json
import sys
from pathlib import Path

from backend.gate.agreement import READERS
from backend.ids import prescription_id_for
from backend.pipeline import run

args = [a for a in sys.argv[1:] if not a.startswith("--")]
image = args[0] if args else "test_images/6.png"
pid = prescription_id_for(image)   # same photo -> same id, so precomputed Adaption answers are found
required = ("gemini", "rules_parser") if "--without-adaption" in sys.argv else READERS
gate, extras = run(image, pid, required=required)

out = Path("live_outputs/pipeline")
out.mkdir(parents=True, exist_ok=True)
path = out / f"{pid}.json"
path.write_text(json.dumps({"gate": gate.to_dict(), **extras}, indent=2, ensure_ascii=False), encoding="utf-8")

if gate.reduced:
    print("!! REDUCED GATE (development only): Adaption is not checked. Not the three-way demo.")
print(f"transcription: {extras['transcription']}")
for label, r in gate.readers.items():
    if label.startswith("_"):
        continue
    print(f"  {label:13} {r['status']:12} {r.get('source') or ''} {r.get('detail') or ''}")
print(f"{gate.flagged_count} flagged, {gate.incomplete_count} incomplete fields; red lines {[l.line_index for l in gate.lines if l.status == 'red']}")
for line in gate.lines:
    flags = [f for f in line.flagged]
    print(f"\nline {line.line_index} [{line.status.upper()}]  {line.source_lines.get('rules_parser') or ''}")
    for f in flags:
        print(f"  {'FLAG' if f.status == 'flag' else 'INC '} {f.field:17} " + " | ".join(f.reasons))
print(f"\nsaved {path}")
