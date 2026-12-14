"""
Pharmacist review (the approval half of M5). The only path to an approved plan.

- Every flagged field needs a pharmacist decision: pick one reader's value or type one.
- Every red line with a reader safety flag needs an explicit acknowledgement.
- The pharmacist may also change an agreed field or remove a medicine (for example a
  cancelled one). Every decision is recorded with the reader values it replaced.
- approve() refuses until nothing is pending and every medicine has a complete,
  valid schedule. Only approve() produces the structure that the icons, voice,
  read-back sentence and sticker are built from. Nothing reaches the patient before it.

The AI never writes the final medicine name: it is whatever the pharmacist accepts or types.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional

from backend.gate.agreement import FIELD_IDS, GateResult, SLOTS

ENUMS = {
    "form": {"tablet", "capsule", "syrup", "drops", "ointment", "injection", "inhaler", "other"},
    "dose_unit": {"tablet", "capsule", "ml", "drops", "puff", "application", "unit"},
    "food_relation": {"before_food", "after_food", "with_food", "any"},
}


class ReviewError(ValueError):
    pass


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _check_value(field_id: str, v: Any) -> Any:
    """Type-check one pharmacist value. Never converts meaning, only shape."""
    if field_id == "medicine_name":
        if not isinstance(v, str) or not v.strip():
            raise ReviewError("medicine_name must be non-empty text")
        return v.strip()
    if field_id in ENUMS:
        if v not in ENUMS[field_id]:
            raise ReviewError(f"{field_id} must be one of {sorted(ENUMS[field_id])}")
        return v
    if field_id.startswith("dosage."):
        if v is None:
            return None  # only valid for an as-needed medicine; checked at approval
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v < 0 or v > 20:
            raise ReviewError(f"{field_id} must be a number from 0 to 20")
        return float(v)
    if field_id == "duration_days":
        if isinstance(v, bool) or not isinstance(v, int) or v < 1 or v > 3650:
            raise ReviewError("duration_days must be a whole number of days, 1 or more")
        return v
    if field_id == "as_needed":
        if not isinstance(v, bool):
            raise ReviewError("as_needed must be true or false")
        return v
    if field_id == "max_per_day":
        if v is None:
            return None
        if isinstance(v, bool) or not isinstance(v, (int, float)) or v <= 0:
            raise ReviewError("max_per_day must be a positive number or empty")
        return float(v)
    raise ReviewError(f"unknown field {field_id}")


@dataclass
class Decision:
    line_index: int
    field: str
    value: Any
    chosen_from: Optional[str]          # a reader label, or None if typed by the pharmacist
    reader_values: dict[str, Any]
    was_flagged: bool
    note: Optional[str]
    at: str


@dataclass
class ReviewSession:
    gate: GateResult
    decisions: dict[tuple[int, str], Decision] = field(default_factory=dict)
    acknowledged: dict[int, str] = field(default_factory=dict)   # line -> time
    removed: dict[int, str] = field(default_factory=dict)        # line -> reason
    approved: Optional[dict] = None

    # ------------------------------------------------------------ state
    def _line(self, line_index: int):
        try:
            return self.gate.line(line_index)
        except StopIteration:
            raise ReviewError(f"no line {line_index}") from None

    def pending_fields(self) -> list[tuple[int, str]]:
        return [(l.line_index, f.field) for l in self.gate.lines if l.line_index not in self.removed
                for f in l.flagged if (l.line_index, f.field) not in self.decisions]

    def pending_acknowledgements(self) -> list[int]:
        return [l.line_index for l in self.gate.lines
                if l.line_reasons and l.line_index not in self.removed and l.line_index not in self.acknowledged]

    def current_value(self, line_index: int, field_id: str) -> Any:
        d = self.decisions.get((line_index, field_id))
        if d is not None:
            return d.value
        fc = self._line(line_index).get(field_id)
        return fc.value if fc.status == "agree" else None

    # ------------------------------------------------------------ actions
    def decide(self, line_index: int, field_id: str, *, value: Any = None, use_reader: Optional[str] = None,
               note: Optional[str] = None) -> Decision:
        """Resolve a flagged field, or change an agreed one. Pick a reader's value or type one."""
        if self.approved is not None:
            raise ReviewError("plan already approved; start a new review to change it")
        if field_id not in FIELD_IDS:
            raise ReviewError(f"unknown field {field_id}")
        line = self._line(line_index)
        if line_index in self.removed:
            raise ReviewError(f"line {line_index} was removed")
        fc = line.get(field_id)
        if use_reader is not None:
            if use_reader not in line.present:
                raise ReviewError(f"{use_reader} has no reading for line {line_index}")
            value = fc.votes[use_reader]
        checked = _check_value(field_id, value)
        d = Decision(line_index, field_id, checked, use_reader, dict(fc.votes), fc.status != "agree", note, _now())
        self.decisions[(line_index, field_id)] = d
        return d

    def acknowledge(self, line_index: int) -> None:
        """Pharmacist confirms they read the readers' safety notes for this line."""
        self._line(line_index)
        self.acknowledged[line_index] = _now()

    def remove_line(self, line_index: int, reason: str) -> None:
        """Drop a medicine from the plan (e.g. struck through). The reason is kept for audit."""
        self._line(line_index)
        if not reason or not reason.strip():
            raise ReviewError("give a reason for removing a medicine")
        self.removed[line_index] = reason.strip()

    # ------------------------------------------------------------ approval
    def problems(self) -> list[str]:
        out = [f"line {i}: {f} not reviewed" for i, f in self.pending_fields()]
        out += [f"line {i}: reader safety notes not acknowledged" for i in self.pending_acknowledgements()]
        kept = [l for l in self.gate.lines if l.line_index not in self.removed]
        if not kept:
            out.append("no medicines left in the plan")
        for l in kept:
            i = l.line_index
            v = {f: self.current_value(i, f) for f in FIELD_IDS}
            for f in ("medicine_name", "form", "dose_unit", "food_relation", "duration_days", "as_needed"):
                if v[f] is None:
                    out.append(f"line {i}: {f} has no value")
            slots = [v[f"dosage.{s}"] for s in SLOTS]
            if v["as_needed"] is True:
                if any(s is not None for s in slots):
                    out.append(f"line {i}: an as-needed medicine has no fixed times; clear the dosage slots")
            elif v["as_needed"] is False:
                if any(s is None for s in slots):
                    out.append(f"line {i}: every time slot needs a number (0 for none)")
                elif not any(s > 0 for s in slots):
                    out.append(f"line {i}: no dose at any time")
        return out

    def can_approve(self) -> bool:
        return not self.problems()

    def approve(self, pharmacist_id: str, language: str, allowed_languages: Optional[set[str]] = None) -> dict:
        if not pharmacist_id or not pharmacist_id.strip():
            raise ReviewError("pharmacist_id is required")
        if allowed_languages is not None and language not in allowed_languages:
            raise ReviewError(f"language must be one of {sorted(allowed_languages)}")
        if not language:
            raise ReviewError("pick the patient's language")
        issues = self.problems()
        if issues:
            raise ReviewError("cannot approve yet: " + "; ".join(issues))

        medicines = []
        for l in self.gate.lines:
            if l.line_index in self.removed:
                continue
            i = l.line_index
            v = {f: self.current_value(i, f) for f in FIELD_IDS}
            medicines.append({
                "line_index": i,
                "medicine_name": v["medicine_name"],            # pharmacist screen only; never rendered for the patient
                "form": v["form"],
                "dose_unit": v["dose_unit"],
                "dosage": {s: v[f"dosage.{s}"] for s in SLOTS},
                "food_relation": v["food_relation"],
                "duration_days": v["duration_days"],
                "as_needed": v["as_needed"],
                "max_per_day": v["max_per_day"],
            })
        self.approved = {
            "prescription_id": self.gate.prescription_id,
            "approved_by": pharmacist_id.strip(),
            "approved_at": _now(),
            "language": language,
            "medicines": medicines,
            "audit": {
                "decisions": [d.__dict__ for d in self.decisions.values()],
                "acknowledged_lines": self.acknowledged,
                "removed_lines": self.removed,
                "readers": self.gate.readers,
                "precomputed_readers": self.gate.precomputed_readers,
                "flagged_fields_at_review": self.gate.flagged_count,
            },
        }
        return self.approved
