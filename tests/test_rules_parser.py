"""Rules Parser: plain-code reader over the transcript. Never guesses; flags what it cannot fix."""
import pytest

from backend.rules_parser.parser import parse, parse_line
from backend.schemas.prescription_schema import Medicine
from backend.transcript.model import Transcript


def slots(d):
    return tuple(d["dosage"][s] for s in ("morning", "afternoon", "evening", "night"))


CASES = [
    # text, name, form, unit, slots, food, days, as_needed
    ("Tab. Pan 40 1-0-1 PC x 5 days", "Pan 40", "tablet", "tablet", (1, 0, 0, 1), "after_food", 5, False),
    ("T. Acyclovir 400 1-0-0-1 x 5 days", "Acyclovir 400", "tablet", "tablet", (1, 0, 0, 1), None, 5, False),
    ("T. Zincovit 1-0-0-0 x 1 week", "Zincovit", "tablet", "tablet", (1, 0, 0, 0), None, 7, False),
    ("Syp DELCON 3 mL TDS x 5 d", "DELCON", "syrup", "ml", (3, 3, 0, 3), None, 5, False),
    ("Syp MEFTAL-P (100/5) 3 mL SOS", "MEFTAL-P (100/5)", "syrup", "ml", (None,) * 4, None, None, True),
    ("Tab Sizodon Plus 1-x-x-1 [6 months]", "Sizodon Plus", "tablet", "tablet", (1, 0, 0, 1), None, 180, False),
    ("Cap Amoxil 500 1-0-1 khane ke baad x 5 days", "Amoxil 500", "capsule", "capsule", (1, 0, 0, 1), "after_food", 5, False),
    ("Tab Xyzal 5 mg HS x 10 days AC", "Xyzal 5 mg", "tablet", "tablet", (0, 0, 0, 1), "before_food", 10, False),
    ("Metformin hydrochloride 500 mg tablet Take 1 tablet (500 mg total) by mouth in the morning with "
     "breakfast and 1 tablet in the evening with dinner.",
     "Metformin hydrochloride 500 mg tablet", "tablet", "tablet", (1, 0, 1, 0), "with_food", None, False),
]


@pytest.mark.parametrize("text,name,form,unit,sl,food,days,prn", CASES)
def test_reads_known_patterns(text, name, form, unit, sl, food, days, prn):
    d = parse_line(1, text)
    Medicine.model_validate(d)
    assert (d["medicine_name"], d["form"], d["dose_unit"]) == (name, form, unit)
    assert slots(d) == sl
    assert (d["food_relation"], d["duration_days"], d["as_needed"]) == (food, days, prn)


def test_clean_line_needs_no_pharmacist():
    d = parse_line(1, "Cap Amoxil 500 1-0-1 PC x 5 days")
    assert d["needs_pharmacist"] is False and d["flagged_fields"] == [] and d["reason_codes"] == []


def test_name_is_copied_never_corrected():
    d = parse_line(1, "Tab Paracetamoll 500 1-0-1 PC x 3 days")
    assert d["medicine_name"] == "Paracetamoll 500"


def test_unreadable_name_is_flagged():
    d = parse_line(1, "Tab Am?xil 500 1-0-1 PC x 5 days")
    assert "medicine_name" in d["flagged_fields"] and "illegible_name" in d["reason_codes"]


def test_unreadable_slot_is_null_and_flagged_known_slots_kept():
    d = parse_line(1, "Tab Dolo 650 1-0-? PC x 3 days")
    assert slots(d) == (1, 0, 0, None)
    assert "dosage" in d["flagged_fields"] and "illegible_dose" in d["reason_codes"]


def test_pattern_contradicting_bd_is_flagged():
    d = parse_line(1, "Tab. Drotin M 1-1-1 [BBF BD]")
    assert slots(d) == (1, 1, 0, 1)
    assert "dosage" in d["flagged_fields"] and "conflicting_instructions" in d["reason_codes"]


def test_bd_always_flags_food_like_the_gemini_reader():
    d = parse_line(1, "Tab. Pan 40 1-0-1 [BBF BD]")
    assert d["food_relation"] == "before_food" and "food_relation" in d["flagged_fields"]


@pytest.mark.parametrize("text", ["Syp CALPOL (250/5) 4 mL Q6H x 3 d", "Tab A 1 every 8 hours x 3 days"])
def test_every_n_hours_is_not_forced_into_slots(text):
    d = parse_line(1, text)
    assert slots(d) == (None,) * 4 and d["as_needed"] is False
    assert "dosage" in d["flagged_fields"] and "unrecognized_shorthand" in d["reason_codes"]


@pytest.mark.parametrize("text", ["Tab A twice a day", "Syp C TDS", "Tab D QID x 5 days"])
def test_unclear_frequency_is_null_and_flagged(text):
    d = parse_line(1, text)
    assert slots(d) == (None,) * 4 and "dosage" in d["flagged_fields"]


def test_lotion_is_not_relabelled():
    d = parse_line(1, "Caladryl lotion 1/2")
    assert d["form"] is None and d["dose_unit"] is None and slots(d) == (None,) * 4
    assert {"form", "dose_unit", "dosage"} <= set(d["flagged_fields"])


def test_months_are_approximate_and_flagged():
    d = parse_line(1, "Tab Qutipin 200mg x-x-x-1 [6 months]")
    assert d["duration_days"] == 180 and "duration_days" in d["flagged_fields"]
    assert "approximate" in d["reason_text"]


@pytest.mark.parametrize("text", ["Tab Y 1-0-1 PC. Days supply: 30", "Tab Y 1-0-1 PC. Rest for 4 days"])
def test_days_supply_and_rest_are_not_durations(text):
    d = parse_line(1, text)
    assert d["duration_days"] is None and "duration_days" in d["flagged_fields"]


def test_two_durations_conflict():
    d = parse_line(1, "Tab Y 1-0-1 PC x 5 days x 7 days")
    assert d["duration_days"] is None and "conflicting_instructions" in d["reason_codes"]


def test_conflicting_food_words():
    d = parse_line(1, "Tab Y 1-0-1 AC PC x 5 days")
    assert d["food_relation"] is None and "conflicting_instructions" in d["reason_codes"]


def test_written_maximum_only():
    assert parse_line(1, "Tab Z 1 SOS max 3 a day")["max_per_day"] == 3.0
    assert parse_line(1, "Tab Z 1 SOS")["max_per_day"] is None


def test_quantity_and_pattern_disagree():
    d = parse_line(1, "Tab X 2 tablets 1-0-3 AC x 5 days")
    assert d["medicine_name"] == "X"
    assert slots(d) == (2, 0, 0, None) and "dosage" in d["flagged_fields"]


def test_blank_line_abstains():
    d = parse_line(3, None)
    Medicine.model_validate(d)
    assert d["needs_pharmacist"] and d["medicine_name"] is None and d["line_index"] == 3


def test_whole_transcript_is_schema_valid_with_null_evidence():
    t = Transcript.from_texts("rx_t", ["Tab A 1-0-1 PC x 5 days", "Syp B 5 ml BD", None, "Tab C SOS"])
    out = parse(t)
    assert out.reader.value == "rules_parser" and out.run_index is None
    assert [m.line_index for m in out.medicines] == [1, 2, 3, 4]
    assert all(v is None for m in out.medicines for v in m.evidence.model_dump().values())


def test_strength_in_name_is_not_a_count():
    assert slots(parse_line(1, "Tab Atorva 10 BD PC x 30 days")) == (1, 0, 0, 1)
    assert parse_line(1, "Tab Dolo 650 1 BD PC x 3 days")["medicine_name"] == "Dolo 650"


def test_lone_small_number_before_frequency_is_flagged_not_guessed():
    d = parse_line(1, "Tab B 2 BD PC x 5 days")
    assert {"medicine_name", "dosage"} <= set(d["flagged_fields"])


def test_week_fraction_duration_with_abbreviation():
    d = parse_line(1, "Tab. Levocet BD BBF x 3/7")
    assert slots(d) == (1, 0, 0, 1) and d["duration_days"] == 3


def test_sentence_with_trailing_food_and_duration():
    d = parse_line(1, "Tab Z Take 1 tablet in the morning and 1 tablet at night, after meals, for 7 days")
    assert slots(d) == (1, 0, 0, 1) and d["food_relation"] == "after_food" and d["duration_days"] == 7


@pytest.mark.parametrize("text", ["Tab B 1-0-0 PC x 2-3 weeks", "Cap D 1-0-1 x 7 days, then 1-0-0 x 7 days",
                                  "Tab E 1-0-1 PC for 1 to 2 months"])
def test_ranges_and_tapers_have_no_single_duration(text):
    d = parse_line(1, text)
    assert d["duration_days"] is None and "duration_days" in d["flagged_fields"]


@pytest.mark.parametrize("text,food,days", [
    ("Cap Omez 20 1-0-0 khali pet x 14 days", "before_food", 14),
    ("Tab Amlong 5 1-0-0 sapadukku apram x 30 days", "after_food", 30),
    ("Tab Pan 40 1-0-1 sapadukku munnadi 5 naal", "before_food", 5),
    ("Tab Duolin 1-x-1 khane ke saath 21 din", "with_food", 21),
    ("Tab A 1-0-1 bhojan ke baad 2 hafte", "after_food", 14),
])
def test_hindi_tamil_food_and_days(text, food, days):
    d = parse_line(1, text)
    assert d["food_relation"] == food and d["duration_days"] == days


@pytest.mark.parametrize("text,indian", [
    ("Betaloc 100 mg - 1 tab BID", "Tab Betaloc 100 mg 1 BD"),
    ("Cimetidine 50 mg - 2 tabs TID", "Tab Cimetidine 50 mg 2 tabs TDS"),
    ("Oxprelol 50 mg - 1 tab QD", "Tab Oxprelol 50 mg 1 OD"),
    ("Tab Dolo 650 1 tab q.h.s.", "Tab Dolo 650 1 HS"),
])
def test_us_shorthand_reads_like_the_indian_form(text, indian):
    us, ind = parse_line(1, text), parse_line(1, indian)
    assert slots(us) == slots(ind) and us["form"] == ind["form"] == "tablet"
    assert us["source_line"] == text            # the line is quoted as written, never rewritten


def test_form_from_a_count_word():
    d = parse_line(1, "Amoxil 500 mg - 1 cap TID x 5 days")
    assert d["form"] == "capsule" and d["dose_unit"] == "capsule" and slots(d) == (1, 1, 0, 1)
    assert d["medicine_name"] == "Amoxil 500 mg"
