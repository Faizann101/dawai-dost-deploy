"""Regression tests: BD is a dosage frequency (twice daily), never a food instruction."""
from types import SimpleNamespace as NS

from backend.gemini import extractor as x


def med(line, food=None, flags=(), dose=(1, 0, 0, 1)):
    return NS(line_index=1, source_line=line, medicine_name="M", dosage=NS(**dict(zip(x._SLOTS, dose))),
              flagged_fields=list(flags), needs_pharmacist=bool(flags), food_relation=food,
              duration_days=5, evidence=NS())


def errors(m):
    return x._review_errors(NS(medicines=[m]))


def test_prompt_defines_bd_as_twice_daily():
    assert "BD (twice daily) -> morning=q, afternoon=0, evening=0, night=q" in x.GEMINI_PROMPT
    assert '"BD" means twice daily, NOT before dinner' in x.GEMINI_PROMPT
    assert "BD = before dinner" not in x.GEMINI_PROMPT


def test_bd_is_not_a_food_cue():
    assert not x._has(x._FOOD_CUE, "Drotin M BD")
    assert not x._has(x._FOOD_CUE, "Drotin M B.D.")
    assert x._has(x._FOOD_CUE, "Drotin M BD PC")


def test_food_value_from_bd_alone_is_rejected():
    assert errors(med("Drotin M BD", food="before_food"))


def test_bd_row_with_null_food_keeps_schedule_and_review_flag():
    assert errors(med("Drotin M BD", flags=["food_relation"])) == []