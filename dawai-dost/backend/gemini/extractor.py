"""
Dawai Dost - Gemini reader (one run).

Contract (see prescription_schema.py, FROZEN v1.0):
  * The frozen Pydantic model is the only judge of schema validity. On top of it,
    a few review checks can only REJECT a draft (never change it).
  * We never edit, repair or default anything the model returned.
  * Technical failures (API down, timeouts) and content failures (the model
    answered but broke the contract) are kept strictly separate:

      OK                 schema-valid output. This is NOT clinical verification.
      MANUAL_REVIEW      the model answered but could not produce contract-valid,
                         trustworthy output (or was blocked) -> pharmacist enters/
                         verifies by hand. Never silently accepted.
      TECHNICAL_FAILURE  no usable answer because of API/network trouble ->
                         retry later. Says nothing about the prescription.
"""
from __future__ import annotations

import copy
import json
import logging
import random
import re
import time
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Optional

from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError

from backend.gemini.config import (
    GEMINI_FALLBACK_MODEL,
    GEMINI_MODEL,
    GEMINI_THINKING_LEVEL,
    GEMINI_TIMEOUT_SECONDS,
    get_client,
)
from backend import shared_contract
from backend.schemas.prescription_schema import ReaderOutput

logger = logging.getLogger("dawai_dost.gemini")  # never log raw model text: it is PHI

# ---------------------------------------------------------------- tunables
MAX_TRANSIENT_ATTEMPTS = 4      # per model, for 429/5xx/network errors
BACKOFF_BASE_S = 2.0
BACKOFF_CAP_S = 20.0
MAX_CONTENT_RETRIES = 2         # extra generations after a contract failure (3 total)
RETRYABLE_HTTP = {408, 429, 500, 502, 503, 504}
MAX_IMAGE_BYTES = 15 * 1024 * 1024
BLOCKED_FINISH = {
    "SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII",
    "IMAGE_SAFETY", "IMAGE_PROHIBITED_CONTENT", "MODEL_ARMOR",
}
_MIME = {
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".webp": "image/webp", ".heic": "image/heic", ".heif": "image/heif",
}
SHARED_BOX_IOU = 0.8            # dosage boxes overlapping this much = same ink
_sleep = time.sleep  # patched in tests

# ---------------------------------------------------------------- prompt
GEMINI_PROMPT = """\
You are the Gemini reader in Dawai Dost, a prescription-checking system.
You TRANSCRIBE what is written. You never correct, complete, interpret clinically
or advise. A pharmacist reviews everything you output.

READING ORDER
1. Find every medicine name, including ones written above, beside or outside a
   numbered list.
2. For EACH name, check for cancellation before reading anything else about it.
3. For each active medicine, follow its own row in the dosage chart.
4. Then attach notes (food, duration, SOS) only where the page shows which rows they cover.

WHAT TO EXTRACT
- One medicines[] entry per active prescribed medicine, top to bottom; line_index 1, 2, 3...
- Ignore clinic header, patient details, dates, diagnoses, signatures and general advice
  ("rest for N days", "call me if problem"). Never create an entry for text that is not a
  medicine.
- Copy prescription_id, run_index, reader and schema_version exactly as given in the
  request metadata.

CANCELLED MEDICINES
- A medicine is cancelled when a stroke, scribble or cross clearly goes through or over its
  NAME to delete it. Do not output an entry for it, and do not give its dosage row,
  food note or duration to another medicine.
- A line that joins a name to dosage symbols, runs between columns, underlines, or forms part
  of the chart grid or a bracket is NOT a cancellation.
- If you cannot tell whether a medicine is cancelled, keep the entry and set
  needs_pharmacist=true, reason_codes including "low_confidence", flagged_fields including
  "medicine_name", reason_text="Possible cancellation; confirm whether medicine is active".

FIELD RULES
medicine_name: copy as written, including any strength and bracketed generic name
  (e.g. "Qutipin 300mg", "Ativan (Lorazepam)"). Never fix spelling, never swap brand and
  generic, never expand abbreviations. Never add a strength that is not written. A leading prefix (Tab, Cap, Syp, Inj) goes to form,
  not the name. A word printed as part of the medicine title stays: "Metformin
  hydrochloride 500 mg tablet" keeps "tablet". Never add a word that is not printed there.
  Transcribe letter by letter from the ink. Do not steer toward a drug name you know. If any
  letter or strength digit is uncertain, give your most literal reading (or null) and set
  needs_pharmacist=true, reason_codes "illegible_name" or "low_confidence", flagged_fields
  "medicine_name".
source_line: this medicine's own line or row as written (dose pattern, timing words, notes,
  SOS). If a bracket or note visibly covers this row, append its exact words in [square
  brackets]. Never append a note that is not visibly linked to this row. null only if nothing
  is legible.
form: from Tab/Tablet, Cap, Syp/Syrup, Inj, Drops, Oint, Inhaler. null if not written.
dose_unit: tablet or capsule when form is tablet/capsule; ml/drops/puff/application/unit only
  if written. null if unclear.
  Lotion, cream, gel and other forms the schema cannot express: never relabel them as a
  syrup, tablet or other form. Use only a permitted value that is truly correct, else null;
  keep the written word in source_line; flag "form", "dose_unit" and "dosage".

ROW ASSOCIATION
- Read the chart one row at a time and keep the written order.
- A row's dosage, and its evidence box, belong to one medicine only. Never borrow from a
  neighbouring row and never reuse one row for two medicines.
- If rows and names cannot be matched with confidence, set the uncertain slots to null and
  flag "dosage".

dosage (units per intake, in dose_unit):
  Read every row, and every position within it, independently.
  ZERO OR NULL - decide this the same way every time:
  - COMPLETE instruction (named times, BD/OD/TDS/HS, or a dose pattern): every time it does
    not give a dose is 0. "1 tablet in the morning" -> 1, 0, 0, 0. "1 in the morning and 1
    in the evening" -> 1, 0, 1, 0.
  - null ONLY when a dose is unreadable or ambiguous, or the instruction does not fix the
    times (e.g. "twice a day" with no convention). Flag "dosage".
  - First decide whether the schedule is complete. It is NOT complete if text is cut off or
    obscured, it says "as directed"/"then"/"taper", or it gives more doses per day than
    times it names. Do not zero-fill an incomplete schedule.
  - Partly readable: keep every known slot, null only the unknown one, flag "dosage". In
    source_line write "?" for each unreadable position, e.g. "1-?-1" -> 1, null, 0, 1.
  - Review flags are per field. An unreadable name, unstated food relation or unknown
    duration never makes a readable dose null. 3-part "1-0-?" -> 1, 0, 0, null.
  - A quantity beside a pattern applies to each non-zero position: "2 tablets 1-0-1" ->
    2, 0, 0, 2.
  - Keep written quantities: "2 tablets BD" -> 2, 0, 0, 2.
  - SOS/PRN: all four null.
  - Column or slot labels on the page come first. If labels contradict the position rules
    below, fill only what you are sure of, null the rest, flag conflicting_instructions.
  - Without labels: 3-part a-b-c -> morning=a, afternoon=b, night=c, evening=0
    4-part a-b-c-d -> morning, afternoon, evening, night
    Any other number of positions, or an unclear layout -> do not force it into these
    slots; null the slots you cannot map and flag "dosage".
  - BD (twice daily) -> morning=q, afternoon=0, evening=0, night=q. If the row's written
    chart disagrees with BD, transcribe the chart and flag "dosage" with
    "conflicting_instructions".
  - OD -> morning=q, others 0 | TDS (three times daily) -> morning, afternoon, night = q,
    evening 0 | HS -> night=q, others 0. q is the written quantity per intake: "3 mL TDS"
    -> morning=3, afternoon=3, evening=0, night=3 (never 1, 1, 0, 1). For a tablet or
    capsule with no written quantity q=1; for a liquid with none, slots are null.
    Keep "TDS" etc. in source_line.
  - Q6H, Q8H, "every N hours": NOT convertible to these slots. All four slots null,
    as_needed=false unless SOS is also written, flag "dosage", keep the wording in
    source_line.
  - Topical or unclear quantities (e.g. a faint "1/2" beside a lotion): do not guess. null
    every unresolved slot (never 0) and flag "dosage".
  - An "x", dash, "0" or "nil" written IN a slot = explicitly none = 0. Example:
    "1 - x - 1" = morning 1, afternoon 0, evening 0, night 1. Here "x" is not unknown and
    not a multiplication sign. A hyphen that only separates positions is not a slot.
    "x - x - 1" = morning 0, afternoon 0, evening 0, night 1. A clearly drawn x is a
    written value: never return null for it.
  - A position that is unreadable or ambiguous, or blank inside a chart row = null, never 0.
  - 1/2 = 0.5, 1/4 = 0.25.
as_needed: true only for SOS / PRN / "if required" / "when needed". false when a fixed
  schedule is written. null if unclear.
  If true: all four dosage slots MUST be null (not 0), even if a quantity is written.
  Never invent a schedule or frequency for a PRN medicine. Keep the word "SOS" in
  source_line.
max_per_day: the written daily maximum, else null. Never calculate one. Keep its wording in
  source_line.
food_relation: before_food (AC, BBF = before breakfast, before food/meals), after_food (PC, after
  food/meals), with_food, or any ONLY when the prescription explicitly says any time /
  irrespective of food.
  - Set it only for the row(s) the annotation is visibly written on, connected to or
    bracketing. One annotation never applies to the whole page by default.
  - "BD" means twice daily, NOT before dinner. It is a dosage frequency and never
    determines food_relation: decide food_relation only from separate food wording. As a
    safeguard, every row carrying BD must set needs_pharmacist=true and include
    "food_relation" in flagged_fields (reason "ambiguous_food_relation" when null, else
    "low_confidence").
  - If you cannot tell which medicine an annotation belongs to, food_relation=null and flag
    every medicine it might belong to.
  - Never use your knowledge of how a medicine is usually taken. If nothing is written
    about food it is null. Null means "not stated"; never turn it into "any" or a guess.
duration_days: days, only from a stated MEDICINE duration in the directions.
  "Days supply", "Dispense", quantity and "Refills" are NOT durations: never convert them,
  and never put them in source_line. A days supply with no stated duration ->
  duration_days=null, ambiguous_duration, flag "duration_days". Keep written duration words
  in source_line. 1 week=7, 2 weeks=14,
  1 month=30, N months=30*N. A brace/bracket/note that visibly covers several lines applies
  to each covered line. "Rest for N days", follow-up or review dates and other advice are
  NOT medicine durations. "continue", "until finished" or not written -> null.
  - If the digit is unclear (e.g. could be 5 or 8), use null and flag "duration_days".
  - Month and year durations are APPROXIMATIONS in days. Whenever you convert one, set
    needs_pharmacist=true, reason_codes including "ambiguous_duration", flagged_fields
    including "duration_days", and say in reason_text what was written, e.g.
    "180 days is approximate; prescription says 6 months".

SAFETY FIELDS (the validator rejects the output otherwise)
needs_pharmacist MUST be true when ANY of these is null: medicine_name, form, dose_unit,
food_relation, as_needed, duration_days; or when any dosage slot is null while as_needed is
false; or when anything is illegible, uncertain, approximated or contradictory.
When needs_pharmacist is true:
  - reason_codes: at least one. medicine_name unreadable -> illegible_name; form null ->
    unclear_form; dose_unit null / dose unclear -> ambiguous_dose; dosage slot unreadable ->
    illegible_dose; food_relation null -> ambiguous_food_relation; duration_days null or
    approximated -> ambiguous_duration (always required when duration is null); unknown
    abbreviation -> unrecognized_shorthand; contradictions -> conflicting_instructions;
    anything else -> low_confidence.
  - flagged_fields: every null or uncertain field (use "dosage" for any dosage slot).
  - reason_text: one short plain sentence, e.g. "Food relation not stated on prescription".
    A possible cancellation or an approximate duration must be mentioned.
When needs_pharmacist is false: reason_codes=[], flagged_fields=[], reason_text=null.
A null field with needs_pharmacist=false is always an error. Never fill in a value just to
avoid flagging. Food not written is the MOST COMMON case: food_relation=null,
needs_pharmacist=true, reason_codes=["ambiguous_food_relation"],
flagged_fields=["food_relation"].

EVIDENCE
For medicine_name, dosage, food_relation, duration_days, as_needed: the box around the
text you read, {ymin,xmin,ymax,xmax}, integers 0-1000 relative to the whole image, y first.
Each dosage box covers only that medicine's row. Never reuse one box for unrelated fields
or rows. null if you cannot localise it or the field
is not written.
evidence.as_needed is null unless the text really contains SOS/PRN wording. An ordinary
dosing instruction is never as_needed evidence.

NOTHING READABLE
If no active medicine can be read (blank, not a prescription, unreadable, or every medicine
cancelled): return exactly one entry: line_index 1; medicine_name, source_line, form,
dose_unit, food_relation, as_needed, duration_days, max_per_day all null; all four dosage
slots null; needs_pharmacist true; reason_codes ["illegible_name","ambiguous_duration"];
flagged_fields ["medicine_name","form","dosage","dose_unit","food_relation",
"duration_days","as_needed"]; evidence all null.
Never invent a medicine.
"""

# Field-level hints injected into the REQUEST copy of the schema only.
_MEDICINE_HINTS = {
    "medicine_name": "Exactly as written incl. strength and bracketed generic. Never corrected. "
                     "Clearly crossed-out medicines get no entry.",
    "as_needed": "true only for SOS/PRN/if required. false for a fixed schedule. If true, all dosage slots must be null.",
    "food_relation": "Only if explicitly written and visibly linked to this row. BD is twice daily, never a food "
                     "instruction; rows with BD must flag this field. Not written => null (never 'any').",
    "duration_days": "Days. null if not written or open-ended (then ambiguous_duration is required). "
                     "Rest/advice periods are not durations. Month/year conversions must be flagged.",
    "needs_pharmacist": "Must be true if any of medicine_name, form, dose_unit, food_relation, as_needed, duration_days is null, "
                        "or a dosage slot is null while as_needed is false, or anything is uncertain or approximated. "
                        "If true: reason_codes non-empty and flagged_fields lists every null/uncertain field.",
}


def build_request_schema(prescription_id: str, run_index: int) -> dict:
    """
    Copy of the frozen JSON Schema, specialised for ONE request:
      * metadata values are pinned with single-value enums so decoding cannot drift
      * short field hints are added
    The frozen model/schema files are not touched; the response is still
    validated by the frozen Pydantic model plus explicit equality checks.
    """
    schema = copy.deepcopy(ReaderOutput.model_json_schema())
    props = schema["properties"]
    props["schema_version"] = {"type": "string", "enum": ["1.0"]}
    props["reader"] = {"type": "string", "enum": ["gemini"]}
    props["run_index"] = {"type": "integer", "enum": [run_index]}
    props["prescription_id"] = {"type": "string", "enum": [prescription_id]}
    med = schema["$defs"]["Medicine"]["properties"]
    for name, hint in _MEDICINE_HINTS.items():
        med[name]["description"] = hint
    schema["$defs"]["Dosage"]["description"] = (
        "Units per intake, from this medicine's own row. 0 = no dose at that time (marked x/dash, "
        "or not named by a complete instruction). null = unreadable or ambiguous. "
        "All four must be null when as_needed is true."
    )
    return schema


# ---------------------------------------------------------------- result types
class ExtractionStatus(str, Enum):
    OK = "ok"
    MANUAL_REVIEW = "manual_review"
    TECHNICAL_FAILURE = "technical_failure"


@dataclass
class Attempt:
    n: int
    model: str
    outcome: str      # ok | transient_api_error | permanent_api_error | network_error |
                      # empty_response | truncated | blocked | malformed_json | contract_violation
    detail: str = ""
    http_code: Optional[int] = None


@dataclass
class ExtractionResult:
    status: ExtractionStatus
    prescription_id: str
    run_index: int
    model: Optional[str] = None
    output: Optional[ReaderOutput] = None       # only when status == OK, exactly as the model returned it
    failure_kind: Optional[str] = None
    failure_detail: Optional[str] = None
    retryable: bool = False                     # meaningful for TECHNICAL_FAILURE
    attempts: list[Attempt] = field(default_factory=list)
    raw_text: Optional[str] = None              # accepted/last model text (contains PHI: store securely)
    rejected_drafts: list[str] = field(default_factory=list)  # every rejected model output, kept for audit

    @property
    def ok(self) -> bool:
        return self.status == ExtractionStatus.OK

    @property
    def pharmacist_attention(self) -> bool:
        """True if this reader says a human must look specifically at this prescription."""
        if self.status == ExtractionStatus.MANUAL_REVIEW:
            return True
        return bool(self.output and any(m.needs_pharmacist for m in self.output.medicines))


class _TechnicalFailure(Exception):
    def __init__(self, kind: str, detail: str, retryable: bool, http_code: Optional[int] = None):
        super().__init__(detail)
        self.kind, self.detail, self.retryable, self.http_code = kind, detail, retryable, http_code


# ---------------------------------------------------------------- helpers
_NET_NAME = re.compile(r"Timeout|Connect|Transport|Network|Protocol|Read|Write|Pool|Remote|Disconnect|Reset", re.I)
_NET_MODULES = {"httpx", "httpx2", "httpcore", "requests", "aiohttp", "urllib3", "socket"}


def _is_transient_network_error(exc: BaseException) -> bool:
    seen: set[int] = set()
    cur: Optional[BaseException] = exc
    while cur is not None and id(cur) not in seen:
        seen.add(id(cur))
        if isinstance(cur, (TimeoutError, ConnectionError)):
            return True
        if type(cur).__module__.split(".")[0] in _NET_MODULES and _NET_NAME.search(type(cur).__name__):
            return True
        cur = cur.__cause__ or cur.__context__
    return False


def _backoff(attempt: int) -> float:
    return min(BACKOFF_CAP_S, BACKOFF_BASE_S * 2 ** (attempt - 1)) * random.uniform(0.5, 1.0)


def _load_image(path: Path) -> tuple[bytes, str]:
    mime = _MIME.get(path.suffix.lower())
    if mime is None:
        raise ValueError(f"Unsupported image type {path.suffix!r}; use one of {sorted(_MIME)}")
    data = path.read_bytes()
    if not data:
        raise ValueError(f"Image file is empty: {path}")
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError(f"Image is {len(data)/1e6:.1f} MB; downscale below {MAX_IMAGE_BYTES//2**20} MB first")
    return data, mime


def _build_config(schema: dict) -> types.GenerateContentConfig:
    kwargs: dict[str, Any] = dict(
        system_instruction=GEMINI_PROMPT,
        response_mime_type="application/json",
        response_json_schema=schema,
        http_options=types.HttpOptions(timeout=int(GEMINI_TIMEOUT_SECONDS * 1000)),
        # temperature deliberately unset: Gemini 3 guidance is to keep the default 1.0,
        # and it keeps the three runs from being near-identical copies of each other.
    )
    if GEMINI_THINKING_LEVEL:
        kwargs["thinking_config"] = types.ThinkingConfig(
            thinking_level=types.ThinkingLevel[GEMINI_THINKING_LEVEL.upper()]
        )
    return types.GenerateContentConfig(**kwargs)


def _generate(client, models: list[str], contents, config, attempts: list[Attempt]):
    """One logical model call with transient-error retries. Raises _TechnicalFailure."""
    last: Optional[_TechnicalFailure] = None
    for model in models:
        for i in range(1, MAX_TRANSIENT_ATTEMPTS + 1):
            try:
                return client.models.generate_content(model=model, contents=contents, config=config), model
            except genai_errors.APIError as exc:
                code = getattr(exc, "code", None)
                detail = f"{code} {getattr(exc, 'status', '')}: {getattr(exc, 'message', '')}"[:300]
                if code in RETRYABLE_HTTP:
                    attempts.append(Attempt(len(attempts) + 1, model, "transient_api_error", detail, code))
                    last = _TechnicalFailure(f"http_{code}", detail, True, code)
                    if i < MAX_TRANSIENT_ATTEMPTS:
                        _sleep(_backoff(i))
                    continue
                # 400 bad request/schema, 401/403 key, 404 model name: retrying cannot help.
                attempts.append(Attempt(len(attempts) + 1, model, "permanent_api_error", detail, code))
                raise _TechnicalFailure(f"http_{code}", detail, False, code)
            except Exception as exc:  # noqa: BLE001
                if not _is_transient_network_error(exc):
                    raise  # a real bug: do not disguise it as an API problem
                detail = f"{type(exc).__name__}: {exc}"[:300]
                attempts.append(Attempt(len(attempts) + 1, model, "network_error", detail))
                last = _TechnicalFailure("network_error", detail, True)
                if i < MAX_TRANSIENT_ATTEMPTS:
                    _sleep(_backoff(i))
    assert last is not None
    raise last


def _inspect_response(resp) -> tuple[Optional[str], Optional[str], str]:
    """-> (text, problem, detail). problem in {None, blocked, empty_response, truncated}."""
    fb = getattr(resp, "prompt_feedback", None)
    if fb is not None and getattr(fb, "block_reason", None):
        return None, "blocked", f"prompt blocked: {fb.block_reason}"
    cands = getattr(resp, "candidates", None) or []
    if not cands:
        return None, "empty_response", "no candidates returned"
    fr = getattr(cands[0], "finish_reason", None)
    fr_name = getattr(fr, "name", str(fr) if fr is not None else "")
    if fr_name in BLOCKED_FINISH:
        return None, "blocked", f"finish_reason={fr_name}"
    try:
        text = resp.text
    except Exception:  # noqa: BLE001
        text = None
    if fr_name == "MAX_TOKENS":
        return text, "truncated", "finish_reason=MAX_TOKENS"
    if not text or not text.strip():
        return None, "empty_response", f"finish_reason={fr_name}"
    return text, None, ""


def _format_errors(exc: ValidationError) -> list[str]:
    out, seen = [], set()
    for e in exc.errors():
        loc = ".".join(str(p) for p in e["loc"]) or "(root)"
        msg = f"{loc}: {e['msg']}"
        if msg not in seen:
            seen.add(msg)
            out.append(msg)
    return out[:15]


def _contract_errors(out: ReaderOutput, prescription_id: str, run_index: int) -> list[str]:
    errs = []
    if out.reader.value != "gemini":
        errs.append(f"reader must be 'gemini', got {out.reader.value!r}")
    if out.run_index != run_index:
        errs.append(f"run_index must be exactly {run_index}, got {out.run_index}")
    if out.prescription_id != prescription_id:
        errs.append(f"prescription_id must be exactly {prescription_id!r}, got {out.prescription_id!r}")
    return errs


def _parse_draft(text: str) -> Optional[dict]:
    try:
        d = json.loads(text)
    except Exception:  # noqa: BLE001
        return None
    meds = d.get("medicines") if isinstance(d, dict) else None
    if not isinstance(meds, list) or not meds or not all(isinstance(m, dict) and isinstance(m.get("line_index"), int) for m in meds):
        return None
    return d


_SCALARS = ("medicine_name", "form", "dose_unit", "food_relation", "duration_days", "as_needed", "max_per_day")
_SLOTS = ("morning", "afternoon", "evening", "night")


def _val(x):
    return getattr(x, "value", x)


# ---------------------------------------------------------------- review checks
# These never alter output. A failed check rejects the draft, so the model must
# flag the field (or withdraw the value); otherwise it ends in MANUAL_REVIEW.
_FOOD_CUE = re.compile(
    r"\b(?:a\.?c|p\.?c|bbf|abf|bbd|abd|bf|af|b/f|a/f)\b"
    r"|\b(?:before|after|with)\s+(?:food|meals?|breakfast|lunch|dinner)\b"
    r"|\bempty\s+stomach\b|\bwith\s+or\s+without\s+food\b"
    r"|\birrespective\s+of\s+(?:food|meals?)\b|\bany\s*time\b",
    re.I,
)
_APPROX_DURATION_CUE = re.compile(
    r"\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|nine|twelve)\s*(?:months?|mths?|years?|yrs?)\b"
    r"|(?:\bx|×)\s*\d+\s*/\s*12\b",
    re.I,
)
_BD_CUE = re.compile(r"\bb\.?d\b", re.I)
_INTERVAL_CUE = re.compile(
    r"\bq\s*\d{1,2}\s*h(?:rs?|ourly)?\b|\bevery\s+\d{1,2}\s*(?:hours?|hrs?|h)\b|\b\d{1,2}\s*hourly\b",
    re.I,
)
_TOPICAL_CUE = re.compile(r"\b(?:lotion|cream|ointment|oint|gel)\b", re.I)
# "5 ml" inside a strength such as 250/5 ml or 250mg/5 ml is not a dose quantity.
_ML_QUANTITY = re.compile(r"(?<![\d./])(?<!/ )(\d+(?:\.\d+)?)\s*ml\b", re.I)
def _has(cue: re.Pattern, text: Optional[str]) -> bool:
    return bool(text and cue.search(text))


def _is_flagged(medicine, field_name: str) -> bool:
    return bool(medicine.needs_pharmacist) and field_name in {_val(f) for f in medicine.flagged_fields}


def _box(medicine, name: str) -> Optional[tuple]:
    box = getattr(getattr(medicine, "evidence", None), name, None)
    coords = tuple(getattr(box, k, None) for k in ("ymin", "xmin", "ymax", "xmax"))
    return None if any(c is None for c in coords) else coords


def _iou(a: tuple, b: tuple) -> float:
    height = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    width = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = height * width
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    if union <= 0:
        return 1.0 if a == b else 0.0
    return inter / union


# Dose-pattern parsing is shared with the other readers.
_written_pattern = shared_contract.written_pattern


def _ml_quantity(line: Optional[str]) -> Optional[float]:
    found = {float(v) for v in _ML_QUANTITY.findall(line or "")}
    return found.pop() if len(found) == 1 else None


def _slot_errors(m) -> list[str]:
    """Contradictions between a medicine's own source_line and its dosage slots."""
    i, line = m.line_index, m.source_line
    got = {s: getattr(m.dosage, s) for s in _SLOTS}
    filled = {s: float(v) for s, v in got.items() if v is not None}
    errs = []
    if (_has(_TOPICAL_CUE, m.medicine_name) or _has(_TOPICAL_CUE, line)) and not _is_flagged(m, "dosage"):
        errs.append(f"line {i} dosage: topical preparation; flag 'dosage' for the pharmacist.")
    if _has(_INTERVAL_CUE, line) and filled:
        errs.append(f"line {i} dosage: an every-N-hours instruction cannot fill day slots; use null and flag 'dosage'.")
    quantity = _ml_quantity(line)
    if quantity is not None:
        if any(v != 0 and v != quantity for v in filled.values()):
            errs.append(f"line {i} dosage: slots must be units per intake and disagree with the written ml; "
                        "set the unresolved slots to null and flag 'dosage'.")
    else:
        written = shared_contract.expected_slots(line)
        if written and not _is_flagged(m, "dosage"):
            for slot, expected in zip(_SLOTS, written):
                if slot in filled and filled[slot] != expected:
                    errs.append(f"line {i} dosage.{slot}: disagrees with source_line; re-check that position "
                                "and flag 'dosage' if unsure.")
    return errs


def _review_errors(out: ReaderOutput) -> list[str]:
    errs: list[str] = []
    for m in out.medicines:
        i = m.line_index
        errs.extend(_slot_errors(m))
        if _has(_BD_CUE, m.source_line) and not _is_flagged(m, "food_relation"):
            errs.append(
                f"line {i} food_relation: row carries BD (a frequency, not a food instruction); flag food_relation for the pharmacist."
            )
        food = _val(m.food_relation)
        if food is not None and not _has(_FOOD_CUE, m.source_line) and not _is_flagged(m, "food_relation"):
            errs.append(
                f"line {i} food_relation: source_line shows no food instruction. If none is visibly "
                "linked to this row use null; if uncertain flag it for the pharmacist."
            )
        if (m.duration_days is not None and _has(_APPROX_DURATION_CUE, m.source_line)
                and not _is_flagged(m, "duration_days")):
            errs.append(
                f"line {i} duration_days: a month/year conversion is approximate. Keep the value and set "
                "needs_pharmacist, ambiguous_duration, flagged_fields duration_days and reason_text."
            )

    # Duration is left out: one written bracket may legitimately cover several rows.
    for name in ("dosage", "medicine_name", "food_relation"):
        boxed = [(m, _box(m, name)) for m in out.medicines]
        boxed = [(m, b) for m, b in boxed if b is not None]
        for pos, (m, box) in enumerate(boxed):
            for other, other_box in boxed[pos + 1:]:
                # A shared name box is tolerated only when both rows already go to the pharmacist.
                if name == "medicine_name" and m.needs_pharmacist and other.needs_pharmacist:
                    continue
                if _iou(box, other_box) >= SHARED_BOX_IOU and not (
                        _is_flagged(m, name) and _is_flagged(other, name)):
                    errs.append(
                        f"lines {m.line_index} and {other.line_index} {name}: both cite the same evidence "
                        f"box. Re-read each row; if the association is uncertain flag '{name}' on both."
                    )
    return errs[:15]


def _clinical_drift(draft: dict, final: ReaderOutput) -> list[str]:
    """
    After a correction round, clinical values may stay the same or become null
    (less certain). They may NOT appear where the draft had null, or change to a
    different value: that would mean the model 'fixed' the validator by altering
    what it claims to have read. source_line may not be rewritten to get past a
    review check either.
    """
    problems: list[str] = []
    old = {m["line_index"]: m for m in draft["medicines"]}
    new = {m.line_index: m for m in final.medicines}
    if set(old) != set(new):
        return [f"medicine lines changed: {sorted(old)} -> {sorted(new)}"]
    for i, o in old.items():
        n = new[i]
        for f in _SCALARS:
            ov, nv = o.get(f), _val(getattr(n, f))
            if ov is not None and nv is not None and ov != nv:
                problems.append(f"line {i} {f}: {ov!r} -> {nv!r}")
            elif ov is None and nv is not None:
                problems.append(f"line {i} {f}: null -> {nv!r}")
        od = o.get("dosage") if isinstance(o.get("dosage"), dict) else {}
        for s in _SLOTS:
            ov, nv = od.get(s), getattr(n.dosage, s)
            if ov is None and nv is not None:
                problems.append(f"line {i} dosage.{s}: null -> {nv!r}")
            elif ov is not None and nv is not None and float(ov) != float(nv):
                problems.append(f"line {i} dosage.{s}: {ov!r} -> {nv!r}")
        old_line = o.get("source_line") if isinstance(o.get("source_line"), str) else None
        if n.food_relation is not None and _has(_FOOD_CUE, n.source_line) and not _has(_FOOD_CUE, old_line):
            problems.append(f"line {i} source_line: food instruction added during correction")
        if n.duration_days is not None and _has(_APPROX_DURATION_CUE, old_line) \
                and not _has(_APPROX_DURATION_CUE, n.source_line):
            problems.append(f"line {i} source_line: month/year wording removed during correction")
        if old_line:
            for label, read in (("dose pattern", _written_pattern), ("ml quantity", _ml_quantity),
                                ("interval", lambda t: _has(_INTERVAL_CUE, t)),
                                ("BD", lambda t: _has(_BD_CUE, t)),
                                ("topical form", lambda t: _has(_TOPICAL_CUE, t))):
                before = read(old_line)
                if before and read(n.source_line) != before:
                    problems.append(f"line {i} source_line: {label} rewritten during correction")
    return problems


def _meta_text(prescription_id: str, run_index: int) -> str:
    return (
        "Request metadata - copy exactly into the JSON: "
        f"prescription_id={prescription_id}; run_index={run_index}; reader=gemini; schema_version=1.0.\n"
        "Read the attached prescription image and return the JSON."
    )


def _correction_text(errors: list[str], prescription_id: str, run_index: int) -> str:
    bullets = "\n".join(f"- {e}" for e in errors)
    return (
        f"The validator rejected your previous JSON:\n{bullets}\n\n"
        "Re-read the image and return the complete corrected JSON.\n"
        "1. Do NOT change any value you read from the image just to satisfy a rule. "
        "If a value is not stated or not legible it stays null. Do NOT edit source_line to "
        "get past a check.\n"
        "2. Fix the safety fields instead: needs_pharmacist, reason_codes, flagged_fields (SAFETY FIELDS rules).\n"
        "3. If as_needed is true, all four dosage slots must be null.\n"
        f"4. Metadata must be exactly prescription_id={prescription_id}; run_index={run_index}; "
        "reader=gemini; schema_version=1.0."
    )


# ---------------------------------------------------------------- main entry
def read_prescription_image(
    image_path: str,
    run_index: int,
    prescription_id: Optional[str] = None,
    *,
    client=None,
) -> ExtractionResult:
    """
    Run ONE Gemini extraction. Programmer errors (bad path, bad run_index) raise.
    Everything that can happen at runtime is returned as an ExtractionResult.
    """
    path = Path(image_path)
    if not path.exists():
        raise FileNotFoundError(f"Prescription image not found: {path}")
    if run_index not in (1, 2, 3):
        raise ValueError("run_index must be 1, 2, or 3")
    prescription_id = prescription_id or path.stem
    image_bytes, mime = _load_image(path)

    own_client = client is None
    client = client or get_client()
    try:
        return _run(client, image_bytes, mime, prescription_id, run_index)
    finally:
        if own_client:
            client.close()


def _run(client, image_bytes: bytes, mime: str, prescription_id: str, run_index: int) -> ExtractionResult:
    attempts: list[Attempt] = []
    rejected: list[str] = []
    config = _build_config(build_request_schema(prescription_id, run_index))
    models = [GEMINI_MODEL] + ([GEMINI_FALLBACK_MODEL] if GEMINI_FALLBACK_MODEL and GEMINI_FALLBACK_MODEL != GEMINI_MODEL else [])

    base_user = types.Content(role="user", parts=[
        types.Part.from_bytes(data=image_bytes, mime_type=mime),
        types.Part.from_text(text=_meta_text(prescription_id, run_index)),
    ])
    contents: list = [base_user]
    draft_for_drift: Optional[dict] = None
    draft_errors: list[str] = []
    last_model: Optional[str] = None
    last_kind, last_detail, last_text = "unknown", "", None

    def result(status, **kw) -> ExtractionResult:
        return ExtractionResult(status=status, prescription_id=prescription_id, run_index=run_index,
                                model=last_model, attempts=attempts, rejected_drafts=rejected, **kw)

    for _ in range(MAX_CONTENT_RETRIES + 1):
        try:
            resp, last_model = _generate(client, models, contents, config, attempts)
        except _TechnicalFailure as tf:
            logger.warning("gemini technical failure: %s", tf.kind)
            return result(ExtractionStatus.TECHNICAL_FAILURE, failure_kind=tf.kind,
                          failure_detail=tf.detail, retryable=tf.retryable)

        n = len(attempts) + 1
        text, problem, detail = _inspect_response(resp)
        if problem == "blocked":
            attempts.append(Attempt(n, last_model, "blocked", detail))
            return result(ExtractionStatus.MANUAL_REVIEW, failure_kind="blocked", failure_detail=detail)
        if problem:  # empty_response / truncated -> fresh retry, nothing to correct
            attempts.append(Attempt(n, last_model, problem, detail))
            if text:
                rejected.append(text)
            last_kind, last_detail, last_text = problem, detail, text
            contents, draft_for_drift = [base_user], None
            continue

        last_text = text
        errors: list[str] = []
        out: Optional[ReaderOutput] = None
        malformed = False
        schedule_errors: list[str] = []
        try:
            out = ReaderOutput.model_validate_json(text)
            schedule_errors, shared_errors = shared_contract.check(out)
            errors = (_contract_errors(out, prescription_id, run_index) + schedule_errors
                      + shared_errors + _review_errors(out))
        except ValidationError as exc:
            errors = _format_errors(exc)
            malformed = any(e["type"] == "json_invalid" for e in exc.errors())

        if errors:
            kind = "malformed_json" if malformed else "contract_violation"
            attempts.append(Attempt(n, last_model, kind, "; ".join(errors)[:600]))
            rejected.append(text)
            last_kind, last_detail = kind, "; ".join(errors)[:600]
            # A wrong 0/null split can only be fixed by changing slot values, which a
            # correction round may not do. Re-read from scratch instead.
            draft = None if malformed or schedule_errors else _parse_draft(text)
            if draft is not None:
                contents = [
                    base_user,
                    types.Content(role="model", parts=[types.Part.from_text(text=text)]),
                    types.Content(role="user", parts=[types.Part.from_text(
                        text=_correction_text(errors, prescription_id, run_index))]),
                ]
            else:
                contents = [base_user]
            draft_for_drift, draft_errors = draft, errors
            continue

        # valid by the frozen model. If this was a correction round, make sure the
        # model did not "fix" the validator by changing what it claims to have read.
        if draft_for_drift is not None:
            drift = _clinical_drift(draft_for_drift, out) + shared_contract.rewrite_errors(draft_for_drift, out, draft_errors)
            if drift:
                detail = "; ".join(drift)[:600]
                attempts.append(Attempt(n, last_model, "contract_violation", "correction altered clinical values: " + detail))
                rejected.append(text)
                return result(ExtractionStatus.MANUAL_REVIEW, failure_kind="correction_changed_clinical_values",
                              failure_detail=detail, raw_text=text)
        attempts.append(Attempt(n, last_model, "ok"))
        return result(ExtractionStatus.OK, output=out, raw_text=text)

    return result(ExtractionStatus.MANUAL_REVIEW, failure_kind=last_kind, failure_detail=last_detail, raw_text=last_text)