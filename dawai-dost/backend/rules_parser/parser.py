"""
Rules Parser: the third reader, and the honest floor in the benchmark.

Plain code, no model. It reads one transcript line at a time and fills the frozen
schema v1.0 (reader="rules_parser"). It never guesses: anything it does not fully
recognise is null and flagged, so it disagrees loudly instead of quietly.

Dosage rules come from backend/shared_contract.py, the same code that checks
Gemini, so the readers cannot drift apart on what "1-0-1" or "3 mL TDS" means.

What it does not do: correct or complete a medicine name, look anything up, or
use knowledge of how a medicine is usually taken.
"""
from __future__ import annotations

import re
from typing import Optional

from backend import shared_contract as sc
from backend.schemas.prescription_schema import SCHEMA_VERSION, ReaderOutput
from backend.transcript.model import Transcript

READER = "rules_parser"

# ------------------------------------------------------------------ form and name
# A leading prefix goes to form, not the name (contract). "T." is common Indian
# shorthand for tablet; see the note in docs/READERS_AND_GATE.md.
_PREFIX = re.compile(
    r"^\s*(?P<p>tab(?:let)?s?|t|cap(?:sule)?s?|syp|syr(?:up)?|inj(?:ection)?|drops?|oint(?:ment)?|inhaler|inh)"
    r"(?:\.\s*|\s+)",
    re.I,
)
_PREFIX_FORM = {
    "tab": "tablet", "tabs": "tablet", "tablet": "tablet", "tablets": "tablet", "t": "tablet",
    "cap": "capsule", "caps": "capsule", "capsule": "capsule", "capsules": "capsule",
    "syp": "syrup", "syr": "syrup", "syrup": "syrup",
    "inj": "injection", "injection": "injection",
    "drop": "drops", "drops": "drops",
    "oint": "ointment", "ointment": "ointment",
    "inhaler": "inhaler", "inh": "inhaler",
}
# A form word printed inside the title ("... 500 mg tablet") sets form but stays in the name.
_TITLE_FORM = re.compile(r"\b(tablets?|capsules?|syrup|ointment|inhaler)\b", re.I)
# Forms the schema cannot express: never relabel them (contract / Gemini prompt).
_UNEXPRESSIBLE = re.compile(r"\b(lotion|cream|gel|powder|sachet|spray|paste|soap|shampoo)\b", re.I)

# Where the name stops and the directions start.
_NAME_END = re.compile(
    "|".join([
        sc._DOSE_PATTERN.pattern,
        r"(?<!\w)(?:o\.?d|b\.?d|t\.?d\.?s|t\.?i\.?d|q\.?i\.?d|h\.?s|sos|prn|stat)\.?(?!\w)",
        r"\bq\s*\d+\s*h\b|\bevery\s+\d+\s*hours?\b",
        r"(?<![\w./])\d+(?:\.\d+)?\s*(?:ml|tabs?|tablets?|caps?|capsules?|drops|puffs?)\b",
        r"(?<![\w./])(?:½|¼|1/2|1/4)\s*(?:tabs?|tablets?)?",
        r"\[",
        r"(?<!\w)sig\b\.?:?",   # "Sig:" (signa) starts the directions on printed prescriptions
        r"(?:\bx|×)\s*\d+\s*(?:days?|d|weeks?|wks?|months?|mths?)\b|(?:\bx|×)\s*\d+\s*/\s*(?:7|52|12)\b",
        r"\b(?:take|apply|instil|use|morning|afternoon|evening|night|bedtime)\b",
        r"\b(?:subah|dopahar|shaam|raat|kaalai|madhiyam|maalai|iravu)\b|सुबह|दोपहर|शाम|रात|காலை|மதியம்|மாலை|இரவு",
        r"\b(?:if required|as needed|when needed|as directed|as advised|zaroorat|twice|thrice|once|daily|every)\b",
        r"\b(?:khane|khana|bhojan|sapadukku|empty stomach|khali pet|any\s*time|continue)\b|खाने|உணவு|சாப்பா",
        r"\s[—–-]\s",
        r"(?<!\w)(?:ac|pc|bbf|abf)(?!\w)",
        r"\b(?:before|after|with)\s+(?:food|meals?|breakfast|lunch|dinner)\b",
    ]),
    re.I,
)


def _split(text: str) -> tuple[Optional[str], Optional[str], str]:
    """-> (prefix form, name, directions). The name is copied, never altered."""
    form = None
    m = _PREFIX.match(text)
    rest = text
    if m:
        form = _PREFIX_FORM[m["p"].lower()]
        rest = text[m.end():]
    cut = _NAME_END.search(rest)
    name = rest[: cut.start()] if cut else rest
    directions = rest[cut.start():] if cut else ""
    name = name.strip().rstrip(",;:").strip()
    # "Dolo 650 1 SOS": a bare 1-4 right before a frequency, after a strength, is a count.
    # "Ondem 4 BD" keeps its 4: with no other number in the name it is the strength.
    if re.match(r"(?:o\.?d|b\.?d|t\.?d\.?s|h\.?s|sos|prn)\b", directions, re.I):
        bare = re.search(r"\s+([1-4]|½|¼|1/2)$", name)
        if bare and re.search(r"\d", name[: bare.start()]):
            directions = f"{bare[1]} {directions}"
            name = name[: bare.start()]
    return form, (name or None), directions.strip()


# ------------------------------------------------------------------ food
_ANY = re.compile(r"\bany\s*time\b|\birrespective of (?:food|meals?)\b|\bwith or without (?:food|meals?)\b", re.I)
_BEFORE = re.compile(
    r"(?<!\w)(?:ac|bbf)(?!\w)|\bbefore\s+(?:food|meals?|breakfast|lunch|dinner)\b|\bempty stomach\b"
    r"|\bkhal[iy]\s+pet\b|\bsapadukku\s+munn?adi\b|\bbhojan\s+se\s+pehle\b"
    r"|\bkhane\s+se\s+pehle\b|खाने\s+से\s+पहले|உணவுக்கு\s*முன்|சாப்பாட்டுக்கு\s*முன்",
    re.I,
)
_AFTER = re.compile(
    r"(?<!\w)(?:pc|abf)(?!\w)|\bafter\s+(?:food|meals?|breakfast|lunch|dinner)\b"
    r"|\bsapadukku\s+app?ram\b|\bsaapitta\s+pin\b|\bbhojan\s+ke\s+baad\b"
    r"|\bkhane\s+ke\s+baad\b|खाने\s+के\s+बाद|உணவுக்குப்?\s*பின்|சாப்பிட்ட\s*பின்",
    re.I,
)
_WITH = re.compile(r"\bwith\s+(?:food|meals?|breakfast|lunch|dinner)\b|\bkhane\s+ke\s+saath\b", re.I)
_BD = re.compile(r"(?<!\w)b\.?d\.?(?!\w)", re.I)


def _food(line: str) -> tuple[Optional[str], bool]:
    """-> (value, conflicting)."""
    if _ANY.search(line):
        return "any", False
    found = {v for v, rx in (("before_food", _BEFORE), ("after_food", _AFTER), ("with_food", _WITH)) if rx.search(line)}
    if len(found) == 1:
        return found.pop(), False
    return None, len(found) > 1


# ------------------------------------------------------------------ duration
_WORD_NUM = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
             "eight": 8, "nine": 9, "ten": 10, "twelve": 12, "a": 1}
_DAY_WORDS = r"days?|d|din|dino|naal|naatkal|दिन|நாள்|நாட்கள்"
_LOCAL_DURATION = re.compile(r"(?<![\d./])\d+\s*(?:din|dino|naal|naatkal|hafte|mahine|दिन|நாள்|நாட்கள்)(?!\w)", re.I)
_DUR = re.compile(
    r"(?<![\d./])(?P<n>\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*"
    r"(?P<u>days?|d|din|dino|naal|naatkal|दिन|நாள்|நாட்கள்|weeks?|wks?|hafte|months?|mths?|mahine)(?!\w)"
    r"|(?:\bx|×)\s*(?P<fn>\d+)\s*/\s*(?P<fd>7|52|12)\b"
    r"|\bfor (?P<a>a|one) (?P<au>week|fortnight|month)\b",
    re.I,
)


def _duration(line: str) -> tuple[Optional[int], bool, bool]:
    """-> (days, approximate, conflicting). Days supply, rest and follow-up are not durations."""
    if not (sc.has_duration_wording(line) or _LOCAL_DURATION.search(line)):
        return None, False, False
    # A range ("2-3 weeks") or a changing schedule ("... then ...") has no single duration.
    if re.search(r"\d\s*(?:-|–|to)\s*\d+\s*(?:days?|d|weeks?|wks?|months?|mths?)\b", line, re.I) \
            or re.search(r"\bthen\b|\btaper", line, re.I):
        return None, False, True
    text = sc._NOT_DURATION.sub(" ", line)
    values, approx = set(), False
    for m in _DUR.finditer(text):
        if m["n"]:
            n = int(m["n"]) if m["n"].isdigit() else _WORD_NUM[m["n"].lower()]
            u = m["u"].lower()
            if u.startswith("w") or u == "hafte":
                values.add(n * 7)
            elif u.startswith("m"):
                values.add(n * 30)
                approx = True
            else:
                values.add(n)
        elif m["fn"]:
            n, d = int(m["fn"]), m["fd"]
            values.add(n if d == "7" else n * 7 if d == "52" else n * 30)
            approx = approx or d == "12"
        else:
            u = m["au"].lower()
            values.add({"week": 7, "fortnight": 14, "month": 30}[u])
            approx = approx or u == "month"
    values.discard(0)
    if len(values) == 1:
        return values.pop(), approx, False
    return None, approx, len(values) > 1


# ------------------------------------------------------------------ maximum per day
_MAX_VALUE = re.compile(
    r"(?:max(?:imum)?|not more than|no more than|not to exceed|up ?to)\s*[:\-]?\s*"
    r"(?P<n>\d+(?:\.\d+)?)\s*(?:tablets?|tabs?|caps?|capsules?|doses?|times?|ml)?\s*"
    r"(?:/|per|a|in)\s*(?:day|24\s*h(?:ours?|rs?)?)\b",
    re.I,
)


# ------------------------------------------------------------------ dosage
_Q_HOURS = re.compile(r"\bq\s*\d+\s*h\b|\bevery\s+\d+\s*hours?\b", re.I)
_UNKNOWN_FREQ = re.compile(r"(?<!\w)(?:t\.?i\.?d|q\.?i\.?d|stat)\.?(?!\w)|twice a day|thrice|once a day|\bdaily\b", re.I)
_FREQ_TOKEN = re.compile(r"(?<![\w.])(o\.?d|b\.?d|t\.?d\.?s|h\.?s)\.?(?!\w)", re.I)


_FORM_MARK = {"syrup": "Syp", "drops": "drops"}


def _sentence_core(directions: str) -> str:
    """Directions without trailing food and duration words, for the plain-sentence reader."""
    t = sc._NOT_DURATION.sub(" ", directions)
    t = _DUR.sub(" ", t)
    t = re.sub(r"\b(?:for|x)\s*$", " ", t)
    for rx in (_ANY, _BEFORE, _AFTER, _WITH):
        t = rx.sub(" ", t)
    return " ".join(t.replace(",", " ").split()).strip(" .")


def _dosage(line: str, directions: str, form: Optional[str] = None):
    """-> (slots|None, as_needed, flags: list[(field, code)])."""
    flags: list[tuple[str, str]] = []
    if sc._PRN.search(line):
        return (None, None, None, None), True, flags
    if _Q_HOURS.search(line):
        return (None, None, None, None), False, [("dosage", "unrecognized_shorthand")]

    expected = sc.expected_slots(line)
    if expected is not None:
        if None in expected:
            code = "illegible_dose" if "?" in line else "conflicting_instructions"
            flags.append(("dosage", code))
        freq = _FREQ_TOKEN.findall(line)
        if len(freq) == 1:
            key = freq[0].lower().replace(".", "")
            written_times = tuple(v not in (0, None) for v in expected)
            if written_times != tuple(bool(s) for s in sc._FREQ_SLOTS[key]):
                flags.append(("dosage", "conflicting_instructions"))
        elif len(freq) > 1:
            flags.append(("dosage", "conflicting_instructions"))
        return expected, False, flags

    # Whole line first, so "Syp"/"ml" still mark a liquid. Sentence form ("Take 1 tablet in the
    # morning ...") only from the directions, where every clause states its own quantity.
    # Abbreviations are read from the directions alone, so a strength in the name ("Atorva 10 BD")
    # is not mistaken for a count; a liquid marker is kept so "Syp X TDS" still needs its ml.
    core = " ".join(sc._DURATION.sub(" ", sc._NOT_DURATION.sub(" ", directions)).split())  # "x 3/7" is not a fraction
    marked = f"{_FORM_MARK[form]} {core}" if form in _FORM_MARK else core
    schedule = (sc.parse_schedule(marked) if directions else None) \
        or (sc._sentence_schedule(_sentence_core(directions)) if directions else None)
    if schedule is not None:
        return schedule, False, flags

    code = "unrecognized_shorthand" if (_UNKNOWN_FREQ.search(line) or _FREQ_TOKEN.search(line)) else "ambiguous_dose"
    return (None, None, None, None), None, [("dosage", code), ("as_needed", code)]


# ------------------------------------------------------------------ one line
_REASON_TEXT = {
    "illegible_name": "Medicine name unclear",
    "unclear_form": "form not recognised",
    "ambiguous_dose": "dose or unit unclear",
    "illegible_dose": "part of the dose pattern unreadable",
    "unrecognized_shorthand": "dosing shorthand not covered by the rules",
    "conflicting_instructions": "directions contradict each other",
    "ambiguous_food_relation": "food relation not stated",
    "ambiguous_duration": "duration not stated or approximate",
    "low_confidence": "needs a check",
}


def _empty_line(line_index: int) -> dict:
    return {
        "line_index": line_index, "medicine_name": None, "form": None, "source_line": None,
        "dosage": {"morning": None, "afternoon": None, "evening": None, "night": None},
        "dose_unit": None, "food_relation": None, "duration_days": None, "as_needed": None,
        "max_per_day": None, "needs_pharmacist": True,
        "reason_codes": ["illegible_name", "ambiguous_duration"],
        "reason_text": "Nothing legible on this line.",
        "flagged_fields": ["medicine_name", "form", "dosage", "dose_unit", "food_relation", "duration_days", "as_needed"],
        "evidence": {k: None for k in ("medicine_name", "dosage", "food_relation", "duration_days", "as_needed")},
    }


# US/Latin frequency shorthand -> the Indian forms the contract defines. Exact synonyms only:
# QID / q6h-style schedules have no 4-slot mapping in the contract and stay flagged.
_US_FREQ = [
    (re.compile(r"(?<!\w)b\.?i\.?d\.?(?!\w)", re.I), "BD"),
    (re.compile(r"(?<!\w)t\.?i\.?d\.?(?!\w)", re.I), "TDS"),
    (re.compile(r"(?<!\w)q\.?h\.?s\.?(?!\w)", re.I), "HS"),
    (re.compile(r"(?<!\w)q\.?d\.?(?!\w)", re.I), "OD"),
]
# "1 tab", "2 tabs", "1 cap" in the directions name the form as plainly as a "Tab" prefix does.
_COUNT_FORM = re.compile(r"(?<![\w./])(?:\d+(?:\.\d+)?|½|¼|1/2|1/4)\s*(?P<f>tabs?|tablets?|caps?|capsules?)\b", re.I)


def parse_line(line_index: int, text: Optional[str]) -> dict:
    """One transcript line -> one schema v1.0 Medicine dict."""
    if not text or not text.strip():
        return _empty_line(line_index)
    original = " ".join(text.split())
    text = original
    for rx, indian in _US_FREQ:
        text = rx.sub(indian, text)
    flags: list[tuple[str, str]] = []

    prefix_form, name, directions = _split(text)
    if prefix_form is None and name:
        cf = _COUNT_FORM.search(directions)
        if cf:
            prefix_form = _PREFIX_FORM.get(cf["f"].lower())
    if name is None or "?" in name:
        flags.append(("medicine_name", "illegible_name"))
    elif re.search(r"[^\x00-\x7F]", name) or len(name.split()) > 4 or re.search(r"\d\s*(?:ml|tabs?)\b", name, re.I):
        flags.append(("medicine_name", "low_confidence"))   # directions may have run into the name

    form = prefix_form
    if form is None and name:
        t = _TITLE_FORM.search(name)
        if t:
            form = _PREFIX_FORM.get(t[1].lower()) or t[1].lower()
    if _UNEXPRESSIBLE.search(text):
        form = None
        flags += [("form", "unclear_form"), ("dose_unit", "ambiguous_dose"), ("dosage", "ambiguous_dose")]
    elif form is None:
        flags.append(("form", "unclear_form"))

    if form in ("tablet", "capsule"):
        dose_unit = form
    elif re.search(r"\d\s*ml\b", text, re.I):
        dose_unit = "ml"
    elif re.search(r"\bdrops?\b", text, re.I):
        dose_unit = "drops"
    elif re.search(r"\bpuffs?\b", text, re.I):
        dose_unit = "puff"
    else:
        dose_unit = None
    if dose_unit is None and ("dose_unit", "ambiguous_dose") not in flags:
        flags.append(("dose_unit", "ambiguous_dose"))

    slots, as_needed, dose_flags = _dosage(text, directions, form)
    flags += dose_flags
    # "Tab B 2 BD": a lone 1-4 ending the name right before a frequency may be a strength or a count.
    if name and re.search(r"(?<![\d.])[1-4]$", name) and not re.search(r"\d", name[:-1]) \
            and re.match(r"(?:o\.?d|b\.?d|t\.?d\.?s|h\.?s)\b", directions, re.I):
        flags += [("medicine_name", "low_confidence"), ("dosage", "ambiguous_dose")]
    if _UNEXPRESSIBLE.search(text) and as_needed is not True:
        slots = (None, None, None, None)

    food, food_conflict = _food(text)
    if food_conflict:
        flags.append(("food_relation", "conflicting_instructions"))
    if food is None:
        flags.append(("food_relation", "ambiguous_food_relation"))
    elif _BD.search(text):
        # Same safeguard as the Gemini reader: BD is a frequency, never a food cue.
        flags.append(("food_relation", "low_confidence"))

    days, approx, dur_conflict = _duration(text)
    if days is None:
        flags.append(("duration_days", "ambiguous_duration"))
        if dur_conflict:
            flags.append(("duration_days", "conflicting_instructions"))
    elif approx:
        flags.append(("duration_days", "ambiguous_duration"))

    max_per_day = None
    if sc._MAX.search(text):
        mv = _MAX_VALUE.search(text)
        if mv:
            max_per_day = float(mv["n"])
        else:
            flags.append(("max_per_day", "low_confidence"))

    flagged, codes = [], []
    for f, c in flags:
        if f not in flagged:
            flagged.append(f)
        if c not in codes:
            codes.append(c)
    needs = bool(flagged)
    reason = None
    if needs:
        reason = "Rules parser: " + "; ".join(_REASON_TEXT[c] for c in codes if c in _REASON_TEXT) + "."
        if approx:
            reason = reason[:-1] + f"; {days} days is approximate, prescription gives months."

    m, a, e, n = slots
    return {
        "line_index": line_index,
        "medicine_name": name,
        "form": form,
        "source_line": original,
        "dosage": {"morning": m, "afternoon": a, "evening": e, "night": n},
        "dose_unit": dose_unit,
        "food_relation": food,
        "duration_days": days,
        "as_needed": as_needed,
        "max_per_day": max_per_day,
        "needs_pharmacist": needs,
        "reason_codes": codes,
        "reason_text": reason,
        "flagged_fields": flagged,
        "evidence": {k: None for k in ("medicine_name", "dosage", "food_relation", "duration_days", "as_needed")},
    }


def parse(transcript: Transcript) -> ReaderOutput:
    """Whole transcript -> validated ReaderOutput. Raises if the parser itself breaks the contract (a bug)."""
    lines = transcript.lines or []
    medicines = [parse_line(l.line_index, l.text) for l in lines] or [_empty_line(1)]
    return ReaderOutput.model_validate({
        "schema_version": SCHEMA_VERSION,
        "prescription_id": transcript.prescription_id,
        "reader": READER,
        "run_index": None,
        "medicines": medicines,
    })
