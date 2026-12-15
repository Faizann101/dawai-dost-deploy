
"""Run three independent Gemini extractions for one prescription image.

Run from the project root:
    python run_live_check.py test_images/1.png

Outputs:
    live_outputs/all_6_images/image_1/run1.json
    live_outputs/all_6_images/image_1/run2.json
    live_outputs/all_6_images/image_1/run3.json
"""

import json
import re
import sys
from pathlib import Path

from backend.gemini.extractor import read_prescription_image

image = sys.argv[1] if len(sys.argv) > 1 else "test_images/3.png"

image_path = Path(image)
match = re.search(r"(\d+)$", image_path.stem)

if not image_path.is_file():
    raise SystemExit(f"Image not found: {image_path}")

if not match:
    raise SystemExit("Image filename must end in a number, e.g. 1.png")

image_number = match.group(1)

out_dir = Path("live_outputs") / "all_6_images" / f"image_{image_number}"
out_dir.mkdir(parents=True, exist_ok=True)

for n in (1, 2, 3):
    print(f"\nStarting image {image_number}, run {n}...")

    r = read_prescription_image(
        str(image_path),
        n,
        f"rx_image_{image_number}"
    )

    record = {
        "image": str(image_path),
        "status": r.status.value,
        "model": r.model,
        "run_index": r.run_index,
        "failure_kind": r.failure_kind,
        "failure_detail": r.failure_detail,
        "attempts": [
            f"{a.outcome} {a.detail}".strip()
            for a in r.attempts
        ],
        "output": r.output.model_dump(mode="json") if r.output else None,
    }

    output_file = out_dir / f"run{n}.json"
    output_file.write_text(
        json.dumps(record, indent=2),
        encoding="utf-8"
    )

    print(f"Status: {r.status.value}")
    print(f"Attempts: {len(r.attempts)}")
    print(f"Saved: {output_file}")

    if r.output:
        print(f"Medicines: {len(r.output.medicines)}")

        for medicine in r.output.medicines:
            d = medicine.dosage
            print(
                f"  {medicine.medicine_name} | "
                f"{d.morning} {d.afternoon} "
                f"{d.evening} {d.night} | "
                f"days={medicine.duration_days} | "
                f"pharmacist_review={medicine.needs_pharmacist} | "
                f"flags={medicine.flagged_fields}"
            )