"""Manual live test:  python run_gemini_test.py test_images/2.png [run_index]"""
import logging
import sys

from backend.gemini.extractor import read_prescription_image

logging.basicConfig(level=logging.INFO)

image = sys.argv[1] if len(sys.argv) > 1 else "test_images/2.png"
run_index = int(sys.argv[2]) if len(sys.argv) > 2 else 2

r = read_prescription_image(image_path=image, run_index=run_index, prescription_id="rx_manual_test")

print(f"\nSTATUS: {r.status.value}   model: {r.model}   pharmacist_attention: {r.pharmacist_attention}")
for a in r.attempts:
    print(f"  attempt {a.n} [{a.model}] {a.outcome} {a.http_code or ''} {a.detail}")
if r.ok:
    print(r.output.model_dump_json(indent=2))
else:
    print(f"FAILURE: {r.failure_kind} (retryable={r.retryable})\n{r.failure_detail}")
    for i, d in enumerate(r.rejected_drafts, 1):
        print(f"\n--- rejected draft {i} ---\n{d}")