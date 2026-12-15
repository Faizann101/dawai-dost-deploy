"""Prescription ids from the image's contents: the same photo always gets the same id.

That is how a precomputed Adaption answer (backend/adaption/precomputed/<id>.json) finds its
prescription again, whether the photo comes in through the API, run_pipeline.py or the tools.
"""
import hashlib
from pathlib import Path


def prescription_id_for(image_path: str) -> str:
    return "rx_" + hashlib.sha256(Path(image_path).read_bytes()).hexdigest()[:12]
