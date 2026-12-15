"""
Steps 4 to 6 end to end: image -> five readings -> agreement gate.

    Gemini x3 (image) ----------------------------\\
    Transcription (image -> text) -> Adaption -----> agreement gate -> pharmacist review
                                  -> Rules Parser /

The three Gemini runs and the transcription run in parallel; each makes its own client.
Returns a GateResult; feed it to backend.gate.review.ReviewSession for approval.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Optional

from backend.adaption import reader as adaption
from backend.adaption.reader import ReaderResult
from backend.gate.agreement import READERS, GateResult, run_gate
from backend.rules_parser import parser as rules
from backend.transcript.model import Transcript


def gemini_result(extraction, run_index: int) -> ReaderResult:
    """Wrap the extractor's ExtractionResult without changing anything in it."""
    status = getattr(extraction.status, "value", extraction.status)
    ok = status == "ok" and extraction.output is not None
    return ReaderResult(
        "gemini", f"gemini_run{run_index}", "ok" if ok else ("unavailable" if status == "technical_failure" else "error"),
        source="live", output=extraction.output if ok else None, model=extraction.model,
        detail="" if ok else f"{status}: {extraction.failure_kind or ''} {extraction.failure_detail or ''}".strip(),
    )


def text_readers(transcript: Optional[Transcript], adaption_mode: Optional[str] = None) -> list[ReaderResult]:
    """Adaption + Rules Parser over one transcript. With no transcript, both are unavailable."""
    if transcript is None:
        return [ReaderResult("adaption", "adaption", "unavailable", detail="no transcript"),
                ReaderResult("rules_parser", "rules_parser", "unavailable", detail="no transcript")]
    rp = ReaderResult("rules_parser", "rules_parser", "ok", source="live", output=rules.parse(transcript))
    return [adaption.read(transcript, mode=adaption_mode), rp]


def run(image_path: str, prescription_id: Optional[str] = None, *, adaption_mode: Optional[str] = None,
        transcript: Optional[Transcript] = None, required: tuple[str, ...] = READERS) -> tuple[GateResult, dict]:
    """
    Live pipeline. Pass `transcript` to skip the transcription call (e.g. a typed fixture).
    -> (gate result, extras with the transcript and transcription status for the UI/logs)
    """
    from backend.gemini.extractor import read_prescription_image
    from backend.transcript.transcriber import transcribe_image

    prescription_id = prescription_id or Path(image_path).stem
    with ThreadPoolExecutor(max_workers=4) as pool:
        runs = {n: pool.submit(read_prescription_image, image_path, n, prescription_id) for n in (1, 2, 3)}
        tr = None if transcript is not None else pool.submit(transcribe_image, image_path, prescription_id)
        gemini = [gemini_result(runs[n].result(), n) for n in (1, 2, 3)]
        extras = {"transcription": "provided" if transcript is not None else None}
        if tr is not None:
            t = tr.result()
            transcript = t.transcript if t.ok else None
            extras["transcription"] = t.status + (f": {t.detail}" if t.detail else "")

    extras["transcript"] = transcript.to_dict() if transcript else None
    gate = run_gate(gemini + text_readers(transcript, adaption_mode), prescription_id, required=required)
    return gate, extras
