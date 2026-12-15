"""
Dawai Dost shared extraction rules on top of the frozen schema v1.0.

Reader-agnostic: works on any ReaderOutput, so Adaption and the Rules Parser can
reuse it. Nothing here changes a value. It only reports why a draft is not
acceptable. It is deliberately conservative: unrecognised wording is not judged.
"""
from __future__ import annotations

import re
from typing import Optional

SLOTS = ("morning", "afternoon", "evening", "night")

_NUM = r"(?:\d/\d|\d+(?:\.\d+)?|½|¼|one|two|three|four|half(?: an?)?|(?:a )?quarter(?: of an?)?)"
_WORDS = {"one": 1.0, "two": 2.0, "three": 3.0, "four": 4.0, "half": 0.5, "quarter": 0.25, "½": 0.5, "¼": 0.25}
_CLAUSE = re.compile(
    rf"(?:take )?(?P<q>{_NUM}) ?(?:tablets?|tabs?|capsules?|caps?|ml)(?: \([^()]*\))?(?: by mouth| orally)?"
    r" (?P<when>in the morning|in the afternoon|in the evening|at night|at bedtime)"
    r"(?: (?:with|before|after) (?:breakfast|lunch|dinner|food|a meal|meals))?",
    re.I,
)
_SLOT_OF = {"in the morning": 0, "in the afternoon": 1, "in the evening": 2, "at night": 3, "at bedtime": 3}
_FREQ = re.compile(r"(?<![\w.])(o\.?d|b\.?d|t\.?d\.?s|h\.?s)\.?(?!\w)", re.I)
_FREQ_SLOTS = {"od": (1, 0, 0, 0), "bd": (1, 0, 0, 1), "tds": (1, 1, 0, 1), "hs": (0, 0, 0, 1)}
# Anything here means a bare abbreviation is not the whole instruction.
_NOT_PLAIN = re.compile(
    r"[\dx½¼?]\s*[-–—]\s*[\dx½¼?]|\bsos\b|\bprn\b|as needed|when needed|if required|\bq\s*\d|"
    r"morning|afternoon|evening|night|bedtime|noon|alternate|weekly|\bstat\b|\bthen\b|taper|"
    r"\bif\b|\bor\b|as directed|as advised|sliding|adjust|drops|puff|lotion|cream|ointment|\bgel\b|apply",
    re.I,
)
_PRN = re.compile(r"\bsos\b|\bprn\b|\bas needed\b|\bwhen needed\b|\bwhen required\b|\bif required\b", re.I)
_MAX = re.compile(r"\bmax(?:imum)?\b|\bno(?:t)? (?:more than|exceed(?:ing)?)\b|\bup ?to\b|\blimit\b", re.I)

# Text that mentions a period but is not a treatment duration.
_NOT_DURATION = re.compile(
    r"days?['’]?s?\s*supply\s*[:\-]?\s*\d*|\d+[\s-]*days?['’]?\s*supply|"
    r"\b(?:rest|review|follow[\s-]?up)\b[^,;.\]]*?\d+\s*(?:days?|weeks?|months?)",
    re.I,
)
_DURATION = re.compile(
    r"(?<![\d.])(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|nine|ten|twelve)\s*"
    r"(?:days?|d|weeks?|wks?|months?|mths?|years?|yrs?)\b"
    r"|(?:\bx|×)\s*\d+\s*/\s*(?:7|52|12)\b|\bfor (?:a|one) (?:week|fortnight|month)\b",
    re.I,
)


_DOSE_TOKEN = r"(?:x|×|\?+|nil|½|¼|\d+(?:\.\d+|/\d+)?)"
_DOSE_PATTERN = re.compile(
    rf"(?<![\w/.\-]){_DOSE_TOKEN}(?:\s*[-–—]\s*{_DOSE_TOKEN}){{2,3}}(?![\w/\-]|\.\d)", re.I
)
_TOKEN_VALUES = {"x": 0.0, "×": 0.0, "nil": 0.0, "½": 0.5, "¼": 0.25}
_MIXED = re.compile(r"(?<![\d./])(\d+)(?:\s+(?=1/[24])|\s*(?=[½¼]))(1/2|1/4|½|¼)")
# A count that may be a quantity but is not attached to a unit we understand.
_LOOSE_QUANTITY = re.compile(
    r"(?<![\w./])(?:[2-9]|10|1\.\d+)(?![\w./])(?!\s*(?:mg|mcg|g\b|iu|%))|"
    r"\b(?:two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:sachets?|tsp|teaspoons?|tbsp|scoops?|units?)\b",
    re.I,
)


def _token_value(token: str) -> Optional[float]:
    token = token.lower()
    if token.startswith("?"):
        return None
    if token in _TOKEN_VALUES:
        return _TOKEN_VALUES[token]
    top, _, bottom = token.partition("/")
    if bottom:
        return float(top) / float(bottom) if float(bottom) else None
    return float(top)


def written_pattern(line: Optional[str]) -> Optional[tuple]:
    """
    Slots of the single dose pattern in the line, else None. Unknown ("?") -> None.
    a-b-c   -> morning=a, afternoon=b, evening=0, night=c
    a-b-c-d -> morning=a, afternoon=b, evening=c, night=d
    """
    found = _DOSE_PATTERN.findall(line or "")
    if len(found) != 1:
        return None
    values = [_token_value(t) for t in re.findall(_DOSE_TOKEN, found[0], re.I)]
    if any(v is not None and v > 20 for v in values):  # a date, not a dose
        return None
    if len(values) == 3:
        values = [values[0], values[1], 0.0, values[2]]
    return tuple(values)


# A quantity with its unit. The strength in "250/5 ml" or "5 mg per 5 ml" is not one.
_STRENGTH_VOLUME = re.compile(r"(?:/|\bper\b)\s*\d+(?:\.\d+)?\s*ml\b", re.I)
_UNIT_QUANTITY = re.compile(
    r"(?<![\d./\-])(\d/\d|\d+(?:\.\d+)?|½|¼|\b(?:one|two|three|four|five|six|half(?: an?)?|quarter(?: of an?)?))\s*"
    r"(?:ml|tablets?|tabs?|capsules?|caps?|drops?|puffs?|sachets?|tsp|teaspoons?)\b",
    re.I,
)


def written_quantities(line: Optional[str]) -> set:
    """Distinct per-intake quantities written with a unit."""
    text = _STRENGTH_VOLUME.sub(" ", line or "")
    text = _MIXED.sub(lambda m: str(int(m[1]) + _number(m[2])), text)
    values = set()
    for token in _UNIT_QUANTITY.findall(text):
        word = token.lower()
        value = {"five": 5.0, "six": 6.0}.get(word)
        value = _number(word) if value is None else value
        if value <= 20:  # "Dolo 650 tab" is a strength
            values.add(value)
    return values


def expected_slots(line: Optional[str]) -> Optional[tuple]:
    """
    The dose pattern with any written quantity applied. A slot is None when it is
    unreadable, or when the pattern and the written quantity disagree.
    """
    pattern = written_pattern(line)
    if pattern is None:
        return None
    quantities = written_quantities(line)
    if not quantities:
        return pattern
    q = next(iter(quantities)) if len(quantities) == 1 else None
    return tuple(
        v if v is None or v == 0 else (q if q is not None and v in (1, q) else None)
        for v in pattern
    )


def _pattern_errors(m) -> tuple[list[str], list[str]]:
    """
    A written dose pattern fixes each slot: readable positions carry the written
    quantity, unreadable ones ("?") are null. A review flag never changes this.
    """
    expected = expected_slots(m.source_line)
    if expected is None or m.as_needed is True:
        return [], []
    schedule, other = [], []
    if tuple(getattr(m.dosage, s) for s in SLOTS) != expected:
        schedule.append(
            f"line {m.line_index} dosage: each readable slot must carry the written quantity; "
            "unreadable or contradictory slots are null."
        )
    if None in expected:
        flagged = {getattr(f, "value", f) for f in m.flagged_fields}
        codes = {getattr(c, "value", c) for c in m.reason_codes}
        if "dosage" not in flagged or not codes & {"illegible_dose", "ambiguous_dose", "conflicting_instructions"}:
            other.append(f"line {m.line_index} dosage: unresolved position; flag 'dosage' with a dose reason code.")
    return schedule, other


def _number(token: str) -> float:
    token = token.lower().strip()
    for word, value in _WORDS.items():
        if word in token:
            return value
    if "/" in token:
        top, bottom = token.split("/")
        return float(top) / float(bottom) if float(bottom) else 0.0
    return float(token)


def _sentence_schedule(line: str) -> Optional[tuple]:
    text = " ".join(line.split()).rstrip(". ")
    text = re.sub(r" (?:for|x) ?\d+ ?(?:days?|weeks?|months?)$", "", text, flags=re.I)
    slots = [0.0, 0.0, 0.0, 0.0]
    used: set[int] = set()
    for part in re.split(r",? and ", text):
        match = _CLAUSE.fullmatch(part)
        if not match:
            return None
        index = _SLOT_OF[match["when"].lower()]
        if index in used:
            return None
        used.add(index)
        slots[index] = _number(match["q"])
    return tuple(slots)


def _abbreviation_schedule(line: str) -> Optional[tuple]:
    found = _FREQ.findall(line)
    if len(found) != 1 or _NOT_PLAIN.search(line):
        return None
    line = _MIXED.sub(lambda m: str(int(m[1]) + _number(m[2])), line)
    liquid = re.search(r"\bml\b|\bsyp\b|\bsyr(?:up)?\b|\bsusp", line, re.I)
    unit = r"ml\b" if liquid else r"(?:tablets?|tabs?|capsules?|caps?)\b"
    quantities = {_number(q) for q in re.findall(rf"(?<![\d./])({_NUM})\s*{unit}", line, re.I)}
    if len(quantities) > 1 or (liquid and not quantities):
        return None
    if not quantities and re.search(r"½|¼|(?<!\d)\d/\d(?!\d)|\bhalf\b|\bquarter\b", line, re.I):
        return None
    if not quantities and not liquid and _LOOSE_QUANTITY.search(_DURATION.sub(" ", line)):
        return None
    q = quantities.pop() if quantities else 1.0
    if not liquid and q > 5:  # a strength written before "tab", not a quantity
        return None
    key = found[0].lower().replace(".", "")
    return tuple(q * s for s in _FREQ_SLOTS[key])


def parse_schedule(line: Optional[str]) -> Optional[tuple]:
    """Complete (morning, afternoon, evening, night) if the wording fully fixes it, else None."""
    if not line or _PRN.search(line):
        return None
    return _sentence_schedule(line) or _abbreviation_schedule(line)


def has_duration_wording(line: Optional[str]) -> bool:
    return bool(line and _DURATION.search(_NOT_DURATION.sub(" ", line)))


def check(output) -> tuple[list[str], list[str]]:
    """-> (schedule_errors, other_errors)."""
    schedule: list[str] = []
    other: list[str] = []
    for m in output.medicines:
        i, line = m.line_index, m.source_line
        expected = parse_schedule(line)
        if expected is not None and m.as_needed is not True:
            got = tuple(getattr(m.dosage, s) for s in SLOTS)
            if got != expected:
                schedule.append(
                    f"line {i} dosage: the written instruction fixes all four slots; unnamed times are 0, not null."
                )
        pattern_schedule, pattern_other = _pattern_errors(m)
        schedule += pattern_schedule
        other += pattern_other
        if m.duration_days is not None and not has_duration_wording(line):
            other.append(
                f"line {i} duration_days: no treatment duration in this medicine's directions. A days-supply, "
                "dispense or refill figure is not a duration: use null and flag it."
            )
        if m.max_per_day is not None and not (line and _MAX.search(line)):
            other.append(f"line {i} max_per_day: no written maximum in source_line; use null.")
        if m.as_needed is False and m.evidence.as_needed is not None:
            other.append(f"line {i} evidence.as_needed: not an SOS/PRN medicine; use null.")
        flagged = {getattr(f, "value", f) for f in m.flagged_fields}
        if line and _PRN.search(line) and m.as_needed is not True and "as_needed" not in flagged:
            other.append(f"line {i} as_needed: SOS/PRN wording present; re-check and flag if uncertain.")
    return schedule, other


_FIELDS = ("medicine_name", "form", "dose_unit", "food_relation", "duration_days", "as_needed", "max_per_day")


def _erased(draft: dict, final, errors: list[str]) -> list[str]:
    """A correction may only withdraw a value that the rejection was actually about."""
    text = " ".join(errors)
    old = {m["line_index"]: m for m in draft["medicines"]}
    problems: list[str] = []
    for m in final.medicines:
        before = old.get(m.line_index, {})
        for f in _FIELDS:
            if before.get(f) is not None and getattr(m, f) is None and f not in text:
                problems.append(f"line {m.line_index} {f}: erased during correction")
        if "dosage" in text or "as_needed" in text:
            continue
        dosage = before.get("dosage") if isinstance(before.get("dosage"), dict) else {}
        for slot in SLOTS:
            if dosage.get(slot) is not None and getattr(m.dosage, slot) is None:
                problems.append(f"line {m.line_index} dosage.{slot}: erased during correction")
    return problems


def rewrite_errors(draft: dict, final, errors: list[str]) -> list[str]:
    """A correction round may not erase unrelated values or edit source_line to get past check()."""
    problems: list[str] = _erased(draft, final, errors)
    old = {m["line_index"]: m.get("source_line") for m in draft["medicines"]}
    for m in final.medicines:
        before = old.get(m.line_index)
        before = before if isinstance(before, str) else None
        after = m.source_line
        if m.duration_days is not None and has_duration_wording(after) and not has_duration_wording(before):
            problems.append(f"line {m.line_index} source_line: duration wording added during correction")
        if m.max_per_day is not None and after and _MAX.search(after) and not (before and _MAX.search(before)):
            problems.append(f"line {m.line_index} source_line: maximum wording added during correction")
        if parse_schedule(before) is not None and parse_schedule(after) != parse_schedule(before):
            problems.append(f"line {m.line_index} source_line: dosing instruction rewritten during correction")
        if written_pattern(before) is not None and written_quantities(after) != written_quantities(before):
            problems.append(f"line {m.line_index} source_line: written quantity changed during correction")
    return problems
