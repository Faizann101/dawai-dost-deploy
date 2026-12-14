"""
Adaption reader: the fine-tuned model, called as an independent second reader.

It reads the same transcript as the Rules Parser, one line per call, and never
sees Gemini's JSON. Three ways to get its answer, tried in the order of the plan:

  1. live      an OpenAI-compatible chat endpoint for the fine-tune
               (Adaption/Together endpoint, or the exported model on a hosted
               open-model service; both speak the same API).
               Env: ADAPTION_API_BASE, ADAPTION_API_KEY, ADAPTION_MODEL
  2. precomputed  backend/adaption/precomputed/<prescription_id>.json, produced
               by running the real fine-tune offline over the demo prescriptions.
               Every result carries source="precomputed" so the UI, the slides and
               the pitch can label it. Never present it as live.
  3. unavailable  no answer. The agreement gate then flags every field.

Mode: ADAPTION_MODE = auto (default: live if configured, else precomputed) | live | precomputed | off.

The fine-tune must be trained on exactly LINE_PROMPT's input/output format.
See docs/READERS_AND_GATE.md, "Adaption training format".
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Optional

from pydantic import ValidationError

from backend.schemas.prescription_schema import SCHEMA_VERSION, Medicine, ReaderOutput
from backend.transcript.model import Transcript

READER = "adaption"
PRECOMPUTED_DIR = Path(__file__).resolve().parent / "precomputed"
_EVIDENCE_NULL = {k: None for k in ("medicine_name", "dosage", "food_relation", "duration_days", "as_needed")}

# The fine-tune's system prompt. Training examples must use the same wording.
LINE_PROMPT = """\
You convert ONE prescription line into strict JSON. Output only the JSON object.
Keys: medicine_name, form, dosage{morning,afternoon,evening,night}, dose_unit,
food_relation, duration_days, as_needed, max_per_day, needs_pharmacist,
reason_codes, reason_text, flagged_fields.
Copy medicine_name exactly as written; never correct or complete it.
Unknown -> null and flag it. 0 means "explicitly no dose at that time".
a-b-c = morning, afternoon, night (evening 0); a-b-c-d = all four.
BD = 1,0,0,1. OD = 1,0,0,0. TDS = 1,1,0,1. HS = 0,0,0,1. SOS/PRN: all four null.
If you are not sure about anything, set needs_pharmacist=true and say why.
"""


@dataclass
class ReaderResult:
    """Uniform wrapper the agreement gate consumes, for every reader."""
    reader: str                    # gemini | adaption | rules_parser
    label: str                     # gemini_run1..3 | adaption | rules_parser
    status: str                    # ok | unavailable | error
    source: Optional[str] = None   # live | precomputed | fixture
    output: Optional[ReaderOutput] = None
    detail: str = ""
    model: Optional[str] = None
    line_errors: dict[int, str] = field(default_factory=dict)  # lines the model answered badly (now abstentions)

    @property
    def ok(self) -> bool:
        return self.status == "ok" and self.output is not None

    def summary(self) -> dict:
        return {"label": self.label, "reader": self.reader, "status": self.status, "source": self.source,
                "model": self.model, "detail": self.detail, "line_errors": self.line_errors}


def abstain_line(line_index: int, source_line: Optional[str], why: str) -> dict:
    """A schema-valid 'I cannot answer this line': every field null and flagged."""
    return {
        "line_index": line_index, "medicine_name": None, "form": None, "source_line": source_line,
        "dosage": {"morning": None, "afternoon": None, "evening": None, "night": None},
        "dose_unit": None, "food_relation": None, "duration_days": None, "as_needed": None,
        "max_per_day": None, "needs_pharmacist": True,
        "reason_codes": ["low_confidence", "ambiguous_duration"],
        "reason_text": f"Adaption gave no usable answer: {why}"[:200],
        "flagged_fields": ["medicine_name", "form", "dosage", "dose_unit", "food_relation", "duration_days", "as_needed"],
        "evidence": dict(_EVIDENCE_NULL),
    }


def _line_from_model(line_index: int, source_line: Optional[str], payload: dict) -> dict:
    """Fill in the keys the model does not produce, then let the frozen schema judge it."""
    if not isinstance(payload, dict):
        raise ValueError("model output is not a JSON object")
    m = dict(payload)
    m["line_index"] = line_index
    m["source_line"] = source_line
    m["evidence"] = dict(_EVIDENCE_NULL)
    return Medicine.model_validate(m).model_dump(mode="json")


# ------------------------------------------------------------------ live
def _post_chat(base: str, key: str, model: str, line: str, timeout: float) -> str:
    body = json.dumps({
        "model": model,
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [{"role": "system", "content": LINE_PROMPT}, {"role": "user", "content": line}],
    }).encode()
    req = urllib.request.Request(
        base.rstrip("/") + "/chat/completions", data=body, method="POST",
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310 (fixed https endpoint from env)
        data = json.loads(resp.read().decode())
    return data["choices"][0]["message"]["content"]


def _strip_fences(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else ""
        t = t.rsplit("```", 1)[0]
    return t.strip()


def read_live(transcript: Transcript, *, call: Optional[Callable[[str], str]] = None) -> ReaderResult:
    """
    One call per line. A bad answer on one line becomes an abstention on that line
    (all null, flagged), never a guess. `call` is injectable for tests.
    """
    model = os.getenv("ADAPTION_MODEL", "dawai-dost")
    if call is None:
        base, key = os.getenv("ADAPTION_API_BASE"), os.getenv("ADAPTION_API_KEY")
        if not (base and key and model):
            return ReaderResult(READER, READER, "unavailable", detail="ADAPTION_API_BASE/KEY/MODEL not set")
        timeout = float(os.getenv("ADAPTION_TIMEOUT_SECONDS", "30"))
        call = lambda line: _post_chat(base, key, model, line, timeout)  # noqa: E731

    meds, errors, network_failures, successes = [], {}, 0, 0
    for line in transcript.lines:
        if network_failures and not successes:
            # The endpoint is down (e.g. the Colab GPU is off): don't wait a full timeout on every line.
            network_failures += 1
            errors[line.line_index] = "network: skipped, endpoint already unreachable"
            meds.append(abstain_line(line.line_index, line.text or None, "endpoint unreachable"))
            continue
        if not line.text:
            meds.append(abstain_line(line.line_index, None, "nothing legible on this line"))
            continue
        try:
            raw = call(line.text)
            meds.append(_line_from_model(line.line_index, line.text, json.loads(_strip_fences(raw))))
            successes += 1
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as exc:
            network_failures += 1
            errors[line.line_index] = f"network: {type(exc).__name__}"
            meds.append(abstain_line(line.line_index, line.text, "endpoint unreachable"))
        except (ValueError, KeyError, TypeError, ValidationError) as exc:
            errors[line.line_index] = f"invalid output: {str(exc)[:160]}"
            meds.append(abstain_line(line.line_index, line.text, "output did not match the schema"))

    if network_failures and not successes and all(e.startswith("network") for e in errors.values()):
        return ReaderResult(READER, READER, "unavailable", source="live", model=model,
                            detail="endpoint unreachable for every line", line_errors=errors)
    out = ReaderOutput.model_validate({
        "schema_version": SCHEMA_VERSION, "prescription_id": transcript.prescription_id,
        "reader": READER, "run_index": None, "medicines": meds or [abstain_line(1, None, "empty transcript")],
    })
    return ReaderResult(READER, READER, "ok", source="live", output=out, model=model, line_errors=errors)


# ------------------------------------------------------------------ precomputed
def read_precomputed(prescription_id: str, directory: Path = PRECOMPUTED_DIR) -> ReaderResult:
    path = directory / f"{prescription_id}.json"
    if not path.is_file():
        return ReaderResult(READER, READER, "unavailable", source="precomputed",
                            detail=f"no precomputed output for {prescription_id}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        meta = data.pop("_meta", {}) if isinstance(data, dict) else {}
        out = ReaderOutput.model_validate(data)
    except (ValueError, ValidationError) as exc:
        return ReaderResult(READER, READER, "error", source="precomputed", detail=f"invalid file: {str(exc)[:200]}")
    if out.reader.value != READER or out.prescription_id != prescription_id:
        return ReaderResult(READER, READER, "error", source="precomputed",
                            detail="file is for a different reader or prescription")
    return ReaderResult(READER, READER, "ok", source="precomputed", output=out, model=meta.get("model"),
                        detail="PRECOMPUTED offline with the fine-tuned model; not a live call")


def read(transcript: Transcript, *, mode: Optional[str] = None) -> ReaderResult:
    mode = (mode or os.getenv("ADAPTION_MODE", "auto")).lower()
    if mode == "off":
        return ReaderResult(READER, READER, "unavailable", detail="ADAPTION_MODE=off")
    if mode == "precomputed":
        return read_precomputed(transcript.prescription_id)
    if mode == "live":
        return read_live(transcript)
    live = read_live(transcript)
    if live.ok:
        return live
    pre = read_precomputed(transcript.prescription_id)
    if not pre.ok:
        pre.detail = f"live: {live.detail}; precomputed: {pre.detail}"
    return pre
