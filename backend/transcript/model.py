"""
The transcript that Adaption and the Rules Parser read.

One entry per medicine, top to bottom, as written on the page: the name and that
medicine's own directions, with any note that visibly covers the row appended in
[square brackets]. "?" marks an unreadable character. Nothing is interpreted.

Both text readers get the same transcript and never see Gemini's structured JSON
(docs/SHARED_EXTRACTION_CONTRACT.md). A transcription mistake therefore reaches
both of them, so their agreement does not confirm the text itself.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


@dataclass(frozen=True)
class TranscriptLine:
    line_index: int          # 1-based, same order as the page; aligns readers
    text: Optional[str]      # None when nothing on the line is legible


@dataclass
class Transcript:
    prescription_id: str
    lines: list[TranscriptLine]
    source: str = "unknown"  # "gemini_transcription" | "fixture" | "manual"
    model: Optional[str] = None
    notes: list[str] = field(default_factory=list)

    def __post_init__(self):
        idx = [l.line_index for l in self.lines]
        if any(i < 1 for i in idx):
            raise ValueError("line_index starts at 1")
        if len(idx) != len(set(idx)):
            raise ValueError("line_index must be unique")

    @classmethod
    def from_texts(cls, prescription_id: str, texts: list[Optional[str]], source: str = "fixture") -> "Transcript":
        return cls(prescription_id, [TranscriptLine(i, t) for i, t in enumerate(texts, start=1)], source=source)

    def to_dict(self) -> dict:
        return {
            "prescription_id": self.prescription_id,
            "source": self.source,
            "model": self.model,
            "lines": [{"line_index": l.line_index, "text": l.text} for l in self.lines],
        }

    @classmethod
    def from_dict(cls, d: dict) -> "Transcript":
        return cls(
            d["prescription_id"],
            [TranscriptLine(int(l["line_index"]), l.get("text")) for l in d["lines"]],
            source=d.get("source", "unknown"),
            model=d.get("model"),
        )
