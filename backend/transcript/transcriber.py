"""
Transcription step: image -> plain text lines for Adaption and the Rules Parser.

A separate Gemini call with its own prompt. It copies text and interprets nothing,
and its output never includes the structured reading of the three Gemini runs.
It reuses the extractor's retry, timeout and safety handling.

Limit (state it in the README): this is still Gemini looking at the image, so an
OCR misreading reaches both text readers. Their agreement checks the
interpretation of the text, not the text itself.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

from backend.transcript.model import Transcript, TranscriptLine

TRANSCRIBE_PROMPT = """\
You copy the medicine lines of a prescription image as plain text. You never
interpret, correct, complete, expand or explain anything.

- One entry per prescribed medicine, top to bottom, line_index 1, 2, 3...
- text = the medicine's name and its own directions exactly as written: prefix
  (Tab, Cap, Syp, T.), name, strength, dose pattern, timing words, food words,
  duration, SOS. Keep the writer's abbreviations and symbols (1-0-1, x, BD, AC, PC).
- If a bracket, brace or note visibly covers this medicine's row, append its exact
  words in [square brackets]. Never attach a note that is not visibly linked.
- Write "?" for each character you cannot read. Never guess a letter or digit.
- A medicine whose name is clearly struck through to delete it gets no entry.
- Skip clinic header, patient details, dates, diagnoses, signatures and general
  advice such as "rest for N days".
- If nothing is legible on a medicine's line, text = null.
- Text in other scripts (Hindi, Tamil, Malayalam...) is copied in that script.
"""

_SCHEMA = {
    "type": "object",
    "properties": {
        "lines": {
            "type": "array",
            "minItems": 1,
            "items": {
                "type": "object",
                "properties": {
                    "line_index": {"type": "integer", "minimum": 1},
                    "text": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                },
                "required": ["line_index", "text"],
            },
        }
    },
    "required": ["lines"],
}


@dataclass
class TranscriptionResult:
    status: str                         # ok | failed
    transcript: Optional[Transcript] = None
    model: Optional[str] = None
    detail: str = ""
    attempts: list = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return self.status == "ok" and self.transcript is not None


def _parse(text: str, prescription_id: str) -> Transcript:
    data = json.loads(text)
    lines = data["lines"]
    idx = [int(l["line_index"]) for l in lines]
    if sorted(idx) != list(range(1, len(idx) + 1)):
        raise ValueError(f"line_index must be 1..{len(idx)} without gaps, got {idx}")
    return Transcript(
        prescription_id,
        [TranscriptLine(int(l["line_index"]), (l.get("text") or None)) for l in sorted(lines, key=lambda l: l["line_index"])],
        source="gemini_transcription",
    )


def transcribe_image(image_path: str, prescription_id: Optional[str] = None, *, client=None,
                     max_tries: int = 2) -> TranscriptionResult:
    # Imported here so the rules parser, gate and tests never need google-genai or a key.
    from google.genai import types

    from backend.gemini import extractor as ex
    from backend.gemini.config import GEMINI_FALLBACK_MODEL, GEMINI_MODEL, GEMINI_TIMEOUT_SECONDS, get_client

    path = Path(image_path)
    if not path.exists():
        raise FileNotFoundError(f"Prescription image not found: {path}")
    prescription_id = prescription_id or path.stem
    image_bytes, mime = ex._load_image(path)
    config = types.GenerateContentConfig(
        system_instruction=TRANSCRIBE_PROMPT,
        response_mime_type="application/json",
        response_json_schema=_SCHEMA,
        http_options=types.HttpOptions(timeout=int(GEMINI_TIMEOUT_SECONDS * 1000)),
    )
    contents = [types.Part.from_bytes(data=image_bytes, mime_type=mime), "Transcribe the medicine lines."]
    models = [GEMINI_MODEL] + ([GEMINI_FALLBACK_MODEL] if GEMINI_FALLBACK_MODEL and GEMINI_FALLBACK_MODEL != GEMINI_MODEL else [])

    own = client is None
    client = client or get_client()
    attempts: list = []
    model = None
    try:
        for _ in range(max_tries):
            try:
                resp, model = ex._generate(client, models, contents, config, attempts)
            except ex._TechnicalFailure as exc:
                return TranscriptionResult("failed", model=model, detail=f"{exc.kind}: {exc.detail}", attempts=attempts)
            text, problem, detail = ex._inspect_response(resp)
            if problem == "blocked":
                return TranscriptionResult("failed", model=model, detail=detail, attempts=attempts)
            if problem or text is None:
                attempts.append(ex.Attempt(len(attempts) + 1, model, problem or "empty_response", detail))
                continue
            try:
                t = _parse(text, prescription_id)
            except (ValueError, KeyError, TypeError) as exc:
                attempts.append(ex.Attempt(len(attempts) + 1, model, "malformed_json", str(exc)[:200]))
                continue
            t.model = model
            return TranscriptionResult("ok", transcript=t, model=model, attempts=attempts)
        return TranscriptionResult("failed", model=model, detail="no valid transcript after retries", attempts=attempts)
    finally:
        if own:
            client.close()
