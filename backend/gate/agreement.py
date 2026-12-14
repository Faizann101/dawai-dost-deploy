"""
Three-reader agreement gate (M4 + M13): confidence is agreement, not a self-rating.

Readers: Gemini (image), Adaption (transcript), Rules Parser (transcript).
Gemini's three runs are ONE reader: its value for a field counts only when its
successful runs agree; run-to-run disagreement is reported as Gemini inconsistency,
not as extra votes.

Per field, per medicine (matched by line_index, contract rule 6):
  agree       all three readers available, their values are equal (name: trim +
              case-insensitive only, rule 7), nobody flagged the field, the shared
              contract check passed, and the agreed value is a real answer.
  flag        any disagreement, any reader flag, a shared-contract failure, Gemini
              runs disagreeing, or an agreed "unknown". Goes to the pharmacist.
  incomplete  no disagreement among the readers that answered, but a reader (or a
              Gemini run) is missing because of a technical failure or a missing line.
              Not counted as agreement or disagreement. Also goes to the pharmacist.

A line is red if any field is flagged, any reader set needs_pharmacist (rule 8:
a safety flag, not a vote) or the medicine order looks different between readers;
"incomplete" if the only issue is missing readings; green otherwise. Green still
needs pharmacist approval: agreed is not approved.

source_line and evidence are shown, never compared (rule 7). Nothing here edits a
reader's value; every original output stays in the result.
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any, Optional

from backend import shared_contract
from backend.adaption.reader import ReaderResult

SLOTS = ("morning", "afternoon", "evening", "night")
GEMINI_RUNS = ("gemini_run1", "gemini_run2", "gemini_run3")
EXPECTED_LABELS = GEMINI_RUNS + ("adaption", "rules_parser")
READERS = ("gemini", "adaption", "rules_parser")

# (field id, flagged_fields entry that covers it, evidence key)
COMPARED = (
    ("medicine_name", "medicine_name", "medicine_name"),
    ("form", "form", None),
    ("dosage.morning", "dosage", "dosage"),
    ("dosage.afternoon", "dosage", "dosage"),
    ("dosage.evening", "dosage", "dosage"),
    ("dosage.night", "dosage", "dosage"),
    ("dose_unit", "dose_unit", None),
    ("food_relation", "food_relation", "food_relation"),
    ("duration_days", "duration_days", "duration_days"),
    ("as_needed", "as_needed", "as_needed"),
    ("max_per_day", "max_per_day", None),
)
FIELD_IDS = tuple(f for f, _, _ in COMPARED)
FLOAT_TOLERANCE = 1e-9
_MISSING = object()


def _value(med, field_id: str):
    if field_id.startswith("dosage."):
        return getattr(med.dosage, field_id.split(".", 1)[1])
    v = getattr(med, field_id)
    return getattr(v, "value", v)


def _norm(field_id: str, v):
    return v.strip().casefold() if field_id == "medicine_name" and isinstance(v, str) else v


def _same(a, b) -> bool:
    if a is None or b is None:
        return a is None and b is None
    if isinstance(a, bool) or isinstance(b, bool):
        return isinstance(a, bool) and isinstance(b, bool) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(float(a), float(b), rel_tol=0, abs_tol=FLOAT_TOLERANCE)
    return a == b


def _flag_value(f) -> str:
    return getattr(f, "value", f)


def _contract_problems(output) -> dict[tuple[int, str], list[str]]:
    """shared_contract.check() errors, keyed by (line, flag key). Never changes a value."""
    out: dict[tuple[int, str], list[str]] = {}
    schedule, other = shared_contract.check(output)
    for err in schedule + other:
        m = re.match(r"line (\d+) ([\w.]+)", err)
        if not m:
            continue
        key = m[2].replace("evidence.", "").split(".")[0]
        out.setdefault((int(m[1]), key), []).append(err)
    return out


@dataclass
class FieldCheck:
    field: str
    status: str                                   # agree | flag | incomplete
    value: Any = None                             # agreed value when status == agree
    votes: dict[str, Any] = field(default_factory=dict)   # gemini_run1..3, adaption, rules_parser (as read)
    reasons: list[str] = field(default_factory=list)
    evidence: Optional[dict] = None               # Gemini box {ymin,xmin,ymax,xmax}, 0-1000
    evidence_from: Optional[str] = None

    def to_dict(self) -> dict:
        return {"field": self.field, "status": self.status, "value": self.value, "votes": self.votes,
                "reasons": self.reasons, "evidence": self.evidence, "evidence_from": self.evidence_from}


@dataclass
class LineCheck:
    line_index: int
    status: str                                   # green | red | incomplete
    fields: list[FieldCheck]
    line_reasons: list[str] = field(default_factory=list)
    reader_notes: dict[str, dict] = field(default_factory=dict)
    source_lines: dict[str, Optional[str]] = field(default_factory=dict)
    present: list[str] = field(default_factory=list)      # labels with a reading for this line
    readers_present: list[str] = field(default_factory=list)

    @property
    def flagged(self) -> list[FieldCheck]:
        """Every field the pharmacist must decide: flagged or incomplete."""
        return [f for f in self.fields if f.status != "agree"]

    def get(self, field_id: str) -> FieldCheck:
        return next(f for f in self.fields if f.field == field_id)

    def to_dict(self) -> dict:
        return {"line_index": self.line_index, "status": self.status, "line_reasons": self.line_reasons,
                "reader_notes": self.reader_notes, "source_lines": self.source_lines,
                "present": self.present, "readers_present": self.readers_present,
                "fields": [f.to_dict() for f in self.fields]}


@dataclass
class GateResult:
    prescription_id: str
    readers: dict[str, dict]                      # per label, plus per-reader summary under "_readers"
    lines: list[LineCheck]
    required: tuple[str, ...] = READERS

    @property
    def reduced(self) -> bool:
        return tuple(self.required) != READERS

    @property
    def all_green(self) -> bool:
        return bool(self.lines) and all(l.status == "green" for l in self.lines)

    @property
    def flagged_count(self) -> int:
        return sum(1 for l in self.lines for f in l.fields if f.status == "flag")

    @property
    def incomplete_count(self) -> int:
        return sum(1 for l in self.lines for f in l.fields if f.status == "incomplete")

    @property
    def precomputed_readers(self) -> list[str]:
        return [k for k, r in self.readers.items() if not k.startswith("_") and r.get("source") == "precomputed"
                and r.get("status") == "ok"]

    def line(self, line_index: int) -> LineCheck:
        return next(l for l in self.lines if l.line_index == line_index)

    def to_dict(self) -> dict:
        return {
            "prescription_id": self.prescription_id,
            "all_green": self.all_green,
            "flagged_fields": self.flagged_count,
            "incomplete_fields": self.incomplete_count,
            "red_lines": [l.line_index for l in self.lines if l.status == "red"],
            "incomplete_lines": [l.line_index for l in self.lines if l.status == "incomplete"],
            "precomputed_readers": self.precomputed_readers,
            "approval_required": True,
            "required_readers": list(self.required),
            "reduced_gate": self.reduced,
            "readers": self.readers,
            "lines": [l.to_dict() for l in self.lines],
        }


def _box(med, key):
    if med is None or key is None:
        return None
    b = getattr(med.evidence, key)
    return b.model_dump() if b is not None else None


def run_gate(results: list[ReaderResult], prescription_id: Optional[str] = None,
             required: tuple[str, ...] = READERS) -> GateResult:
    """
    `required` (reader names) exists only to build the UI before Adaption is served.
    Anything less than all three is reported as reduced_gate=True.
    """
    required = tuple(r for r in READERS if r in required)
    if not required:
        raise ValueError("at least one reader is required")
    by_label: dict[str, ReaderResult] = {}
    for r in results:
        if r.label in by_label:
            raise ValueError(f"duplicate reader label {r.label}")
        by_label[r.label] = r
    unknown = set(by_label) - set(EXPECTED_LABELS)
    if unknown:
        raise ValueError(f"unknown reader labels {sorted(unknown)}")

    ids = {r.output.prescription_id for r in results if r.ok}
    if prescription_id is None:
        if len(ids) > 1:
            raise ValueError(f"readers disagree on prescription_id: {sorted(ids)}")
        prescription_id = ids.pop() if ids else "unknown"
    elif ids - {prescription_id}:
        raise ValueError(f"reader output for another prescription: {sorted(ids - {prescription_id})}")

    def reader_of(label):
        return "gemini" if label.startswith("gemini") else label

    readers: dict[str, dict] = {}
    meds: dict[str, dict[int, Any]] = {}
    contract: dict[str, dict] = {}
    for label in EXPECTED_LABELS:
        r = by_label.get(label)
        if reader_of(label) not in required:
            readers[label] = {"label": label, "status": "skipped", "source": None,
                              "detail": "not required (reduced gate, development only)"}
            continue
        if r is None:
            readers[label] = {"label": label, "status": "missing", "source": None, "detail": "not run"}
            continue
        readers[label] = r.summary()
        if r.ok:
            meds[label] = {m.line_index: m for m in r.output.medicines}
            contract[label] = _contract_problems(r.output)
    ok_runs = [l for l in GEMINI_RUNS if l in meds]
    readers["_readers"] = {
        "gemini": {"available": bool(ok_runs), "runs_ok": len(ok_runs), "runs_expected": 3}
        if "gemini" in required else {"available": False, "skipped": True},
        **{n: {"available": n in meds} if n in required else {"available": False, "skipped": True}
           for n in ("adaption", "rules_parser")},
    }

    all_lines = sorted({i for per in meds.values() for i in per})
    # order check: the same name at different line numbers in different readers
    where: dict[str, dict[str, int]] = {}
    for label, per in meds.items():
        for i, m in per.items():
            if m.medicine_name:
                where.setdefault(m.medicine_name.strip().casefold(), {})[label] = i

    lines: list[LineCheck] = []
    for i in all_lines:
        row = {l: meds.get(l, {}).get(i) for l in EXPECTED_LABELS if reader_of(l) in required}
        line_reasons: list[str] = []
        runs_here = [l for l in GEMINI_RUNS if row.get(l) is not None]
        reader_present = {
            "gemini": bool(runs_here),
            "adaption": row.get("adaption") is not None,
            "rules_parser": row.get("rules_parser") is not None,
        }
        # Unavailable (technical failure / not run) -> incomplete. Ran but found no medicine here -> disagreement.
        def ran(n):
            return any(l in meds for l in EXPECTED_LABELS if reader_of(l) == n)
        unavailable = [n for n in required if not ran(n)]
        no_line = [n for n in required if ran(n) and not reader_present[n]]
        missing_readers = unavailable + no_line
        failed_runs = [l for l in GEMINI_RUNS if "gemini" in required and l not in meds]
        runs_without_line = [l for l in GEMINI_RUNS if "gemini" in required and l in meds and row.get(l) is None]
        for n in unavailable:
            status = ", ".join(readers[l]["status"] for l in EXPECTED_LABELS if reader_of(l) == n)
            line_reasons.append(f"Comparison incomplete: no reading from {n} ({status}).")
        for n in no_line:
            line_reasons.append(f"Different medicine count: {n} has no medicine at line {i}.")
        if runs_here and failed_runs:
            line_reasons.append(f"Comparison incomplete: Gemini has {len(runs_here)} of 3 runs "
                                f"({', '.join(failed_runs)} failed).")
        if runs_here and runs_without_line:
            line_reasons.append(f"Different medicine count: {', '.join(runs_without_line)} has no medicine at line {i}.")

        notes = {l: {"needs_pharmacist": True, "reason_codes": [_flag_value(c) for c in m.reason_codes],
                     "reason_text": m.reason_text}
                 for l, m in row.items() if m is not None and m.needs_pharmacist}
        safety = bool(notes)
        if notes:
            line_reasons.append("Reader safety flag: " + ", ".join(sorted(notes)) + " asked for a pharmacist check.")

        order_issue = False
        for l, m in row.items():
            if m is None or not m.medicine_name:
                continue
            elsewhere = {o: j for o, j in where.get(m.medicine_name.strip().casefold(), {}).items() if j != i and o in row}
            if elsewhere:
                order_issue = True
                line_reasons.append(f"Possible order difference: '{m.medicine_name}' is line {i} for {l} but "
                                    + ", ".join(f"line {j} for {o}" for o, j in sorted(elsewhere.items())) + ".")
                break

        present_meds = [m for m in row.values() if m is not None]
        prn_agreed = bool(present_meds) and not missing_readers and all(m.as_needed is True for m in present_meds)

        checks: list[FieldCheck] = []
        for fid, flag_key, ev_key in COMPARED:
            votes = {l: (_value(m, fid) if m is not None else None) for l, m in row.items()}
            fc = FieldCheck(fid, "agree", votes=votes)
            for l in GEMINI_RUNS:
                if row.get(l) is not None and _box(row[l], ev_key):
                    fc.evidence, fc.evidence_from = _box(row[l], ev_key), l
                    break
            problems, incomplete = [], []

            # Gemini: one reader. Its runs must agree with each other first.
            reader_value: dict[str, Any] = {}
            if "gemini" in required and runs_here:
                rv = [_norm(fid, votes[l]) for l in runs_here]
                if all(_same(rv[0], v) for v in rv[1:]):
                    reader_value["gemini"] = votes[runs_here[0]]
                else:
                    groups: dict[str, list[str]] = {}
                    for l in runs_here:
                        groups.setdefault(repr(votes[l]), []).append(l.replace("gemini_", ""))
                    problems.append("Gemini runs disagree: " + "; ".join(f"{v} in {', '.join(ls)}" for v, ls in groups.items()) + ".")
                    reader_value["gemini"] = _MISSING
            for n in ("adaption", "rules_parser"):
                if n in required and row.get(n) is not None:
                    reader_value[n] = votes[n]

            comparable = {n: v for n, v in reader_value.items() if v is not _MISSING}
            normed = {n: _norm(fid, v) for n, v in comparable.items()}
            vals = list(normed.values())
            if vals and not all(_same(vals[0], v) for v in vals[1:]):
                groups = {}
                for n, v in comparable.items():
                    groups.setdefault(repr(v), []).append(n)
                problems.append("Readers disagree: " + "; ".join(f"{v} from {', '.join(ns)}" for v, ns in groups.items()) + ".")
            nulls = [n for n, v in comparable.items() if v is None]
            if nulls and len(nulls) < len(comparable):
                problems.append("Missing information: " + ", ".join(nulls) + " gave no value where another reader did.")

            flaggers = [l for l, m in row.items() if m is not None and flag_key in {_flag_value(f) for f in m.flagged_fields}]
            if flaggers:
                problems.append("Flagged by " + ", ".join(flaggers) + ".")
            breaches = [f"{l}: {e}" for l, m in row.items() if m is not None
                        for e in contract.get(l, {}).get((i, flag_key), [])]
            if breaches:
                problems.append("Shared contract check failed: " + " | ".join(breaches))

            if no_line or (runs_here and runs_without_line):
                problems.append("Different medicine count: " + ", ".join(no_line + runs_without_line)
                                + " found no medicine at this line.")
            if unavailable:
                incomplete.append("Comparison incomplete: " + ", ".join(unavailable) + " unavailable.")
            if runs_here and failed_runs:
                incomplete.append(f"Gemini run consistency incomplete ({len(runs_here)} of 3 runs).")

            if not problems and not incomplete and vals:
                agreed = comparable[next(iter(comparable))]
                ok_null = fid == "max_per_day" or (fid.startswith("dosage.") and prn_agreed)
                if agreed is None and not ok_null:
                    problems.append("All readers agree the value is unknown.")

            if problems:
                fc.status, fc.reasons = "flag", problems + incomplete
            elif incomplete or not vals:
                fc.status, fc.reasons = "incomplete", incomplete or ["No reader produced a value."]
            else:
                fc.value = comparable[next(iter(comparable))]
            checks.append(fc)

        if any(c.status == "flag" for c in checks) or safety or order_issue or no_line or runs_without_line:
            status = "red"
        elif any(c.status == "incomplete" for c in checks):
            status = "incomplete"
        else:
            status = "green"
        lines.append(LineCheck(
            i, status, checks, line_reasons, notes,
            source_lines={l: (m.source_line if m is not None else None) for l, m in row.items()},
            present=[l for l, m in row.items() if m is not None],
            readers_present=[n for n in required if reader_present[n]],
        ))

    if not lines:
        lines.append(LineCheck(1, "incomplete", [FieldCheck(f, "incomplete", reasons=["No reader produced a reading."])
                                                 for f in FIELD_IDS], ["No reader produced a reading."]))
    return GateResult(prescription_id, readers, lines, required)
