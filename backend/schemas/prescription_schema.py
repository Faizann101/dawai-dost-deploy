"""
Dawai Dost - shared reader contract, FROZEN v1.0
Used by: Gemini reader, Adaption reader, Rules parser. Agreement gate consumes this.

Contract rules (read before coding):
 1. Unknown -> null. Never 0, never a guess, no "unknown" enum values. 0 means "explicitly no dose in this slot".
    Every key is mandatory in every reader's output; the value may be null where allowed.
 2. medicine_name passes through exactly as written. No spelling correction.
 3. Dosage slot mapping for Indian shorthand:
      3-part  a-b-c    -> morning=a, afternoon=b, night=c   (evening = 0)
      4-part  a-b-c-d  -> morning=a, afternoon=b, evening=c, night=d
      BD  -> morning=1, night=1 (others 0) | OD -> morning=1 (others 0)
      TDS -> morning=1, afternoon=1, night=1 (evening 0)
      HS  -> night=1 (others 0)
    Half tablet = 0.5, quarter = 0.25. Liquids use dose_unit "ml" with the ml amount.
 4. as_needed == true (SOS/PRN) -> all four dosage slots are null. Put cap in max_per_day if written.
 5. Duration -> days. "1 week"=7, "2 weeks"=14, "1 month"=30.
    "until finished" / "continue" / missing -> duration_days=null + flag "ambiguous_duration".
 6. Alignment across readers: medicines are matched by line_index (1-based order on the prescription).
 7. Agreement gate compares: medicine_name (trim + case-insensitive only), form, dosage.*,
    dose_unit, food_relation, duration_days, as_needed, max_per_day.
    NOT compared: source_line, evidence, reader, run_index, reason_text.
 8. needs_pharmacist is a safety flag, not a vote: any reader setting it true => RED.
    Even full agreement still requires pharmacist approval. Nothing reaches the patient before approval.
 9. evidence boxes: Gemini native format {ymin, xmin, ymax, xmax}, 0-1000 normalised.
    Adaption and rules_parser keep all evidence keys present, with value null.
"""
from __future__ import annotations

from enum import Enum
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

SCHEMA_VERSION = "1.0"


class Reader(str, Enum):
    gemini = "gemini"
    adaption = "adaption"
    rules_parser = "rules_parser"


class Form(str, Enum):
    tablet = "tablet"
    capsule = "capsule"
    syrup = "syrup"
    drops = "drops"
    ointment = "ointment"
    injection = "injection"
    inhaler = "inhaler"
    other = "other"


class DoseUnit(str, Enum):
    tablet = "tablet"
    capsule = "capsule"
    ml = "ml"
    drops = "drops"
    puff = "puff"
    application = "application"
    unit = "unit"


class FoodRelation(str, Enum):
    before_food = "before_food"
    after_food = "after_food"
    with_food = "with_food"
    any = "any"


class ReasonCode(str, Enum):
    ambiguous_dose = "ambiguous_dose"
    illegible_name = "illegible_name"
    illegible_dose = "illegible_dose"
    ambiguous_food_relation = "ambiguous_food_relation"
    ambiguous_duration = "ambiguous_duration"
    unrecognized_shorthand = "unrecognized_shorthand"
    unclear_form = "unclear_form"
    conflicting_instructions = "conflicting_instructions"
    low_confidence = "low_confidence"
    other = "other"


class FlaggedField(str, Enum):
    medicine_name = "medicine_name"
    form = "form"
    dosage = "dosage"
    dose_unit = "dose_unit"
    food_relation = "food_relation"
    duration_days = "duration_days"
    as_needed = "as_needed"
    max_per_day = "max_per_day"


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Dosage(_Strict):
    morning: Optional[float] = Field(..., ge=0)
    afternoon: Optional[float] = Field(..., ge=0)
    evening: Optional[float] = Field(..., ge=0)
    night: Optional[float] = Field(..., ge=0)


class BoundingBox(_Strict):
    """Gemini-native format, 0-1000 normalised to image size."""
    ymin: int = Field(..., ge=0, le=1000)
    xmin: int = Field(..., ge=0, le=1000)
    ymax: int = Field(..., ge=0, le=1000)
    xmax: int = Field(..., ge=0, le=1000)

    @model_validator(mode="after")
    def _ordered(self):
        if self.ymax <= self.ymin or self.xmax <= self.xmin:
            raise ValueError("bounding box max must be greater than min")
        return self


class Evidence(_Strict):
    """All keys must be present. Non-Gemini readers set every value to null."""
    medicine_name: Optional[BoundingBox]
    dosage: Optional[BoundingBox]
    food_relation: Optional[BoundingBox]
    duration_days: Optional[BoundingBox]
    as_needed: Optional[BoundingBox]


class Medicine(_Strict):
    line_index: int = Field(..., ge=1, description="1-based order on the prescription; used to align readers")
    medicine_name: Optional[str]
    form: Optional[Form]
    source_line: Optional[str] = Field(..., description="Input text for the line. Informational, not compared.")

    dosage: Dosage
    dose_unit: Optional[DoseUnit]
    food_relation: Optional[FoodRelation]
    duration_days: Optional[int] = Field(..., ge=1)
    as_needed: Optional[bool]
    max_per_day: Optional[float] = Field(..., ge=0)

    needs_pharmacist: bool
    reason_codes: list[ReasonCode] = Field(...)
    reason_text: Optional[str] = Field(...)
    flagged_fields: list[FlaggedField] = Field(...)

    evidence: Evidence

    @model_validator(mode="after")
    def _consistency(self):
        slots = [self.dosage.morning, self.dosage.afternoon, self.dosage.evening, self.dosage.night]

        # PRN means slots are null, not 0
        if self.as_needed is True and any(s is not None for s in slots):
            raise ValueError("as_needed=true requires all dosage slots to be null")

        # Unknown duration must be explicitly flagged
        if self.duration_days is None:
            if ReasonCode.ambiguous_duration not in self.reason_codes:
                raise ValueError("Unknown duration requires ambiguous_duration reason_code")
            if FlaggedField.duration_days not in self.flagged_fields:
                raise ValueError("Unknown duration requires duration_days in flagged_fields")

        # Anything unknown forces pharmacist review
        unresolved = (
            self.medicine_name is None
            or self.form is None
            or self.dose_unit is None
            or self.food_relation is None
            or self.as_needed is None
            or self.duration_days is None
            or (self.as_needed is False and any(sl is None for sl in slots))
            or bool(self.flagged_fields)
        )
        if unresolved and not self.needs_pharmacist:
            raise ValueError("null/flagged fields require needs_pharmacist=true")

        # Flag and reason must be consistent
        if self.needs_pharmacist and not self.reason_codes:
            raise ValueError("needs_pharmacist=true requires at least one reason_code")
        if not self.needs_pharmacist and (self.reason_codes or self.flagged_fields):
            raise ValueError("reason_codes/flagged_fields must be empty when needs_pharmacist=false")
        return self


class ReaderOutput(_Strict):
    schema_version: Literal["1.0"]
    prescription_id: str
    reader: Reader
    run_index: Optional[int] = Field(..., ge=1, le=3, description="Gemini runs 1..3. null for other readers.")
    medicines: list[Medicine] = Field(..., min_length=1)

    @model_validator(mode="after")
    def _checks(self):
        if self.reader == Reader.gemini and self.run_index not in (1, 2, 3):
            raise ValueError("Gemini run_index must be 1, 2 or 3")
        if self.reader != Reader.gemini:
            if self.run_index is not None:
                raise ValueError("run_index must be null for non-gemini readers")
            for m in self.medicines:
                if any(v is not None for v in m.evidence.model_dump().values()):
                    raise ValueError("non-gemini readers must set all evidence values to null")
        idx = [m.line_index for m in self.medicines]
        if len(idx) != len(set(idx)):
            raise ValueError("line_index must be unique")
        return self


if __name__ == "__main__":
    import json, pathlib
    out = pathlib.Path(__file__).with_name("prescription.schema.json")
    out.write_text(json.dumps(ReaderOutput.model_json_schema(), indent=2))
    print("wrote", out)
