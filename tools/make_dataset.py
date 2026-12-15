"""
Build the Adaption training set and the held-out test set. Truth first, text second.

Every example starts from a fixed ground-truth structure (name, form, slots, food,
duration...). The prescription line is then RENDERED from it in one of many styles
(English shorthand, Hindi, Tamil, Devanagari, Tamil script). Labels therefore never
come from a model or from the rules parser: they are what the line was built to say.

Ambiguous lines (10-15%) are hand-written below with their "flag it" answers.

    python tools/make_dataset.py
Writes data/adaption/{train,test}.jsonl (chat format), train.csv, test_lines.json, and a summary.
The test set uses different medicine names and some held-out phrasings, and never goes to Adaption.
"""
from __future__ import annotations

import csv
import json
import random
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.adaption.reader import LINE_PROMPT  # noqa: E402
from backend.schemas.prescription_schema import Medicine  # noqa: E402

OUT = ROOT / "data" / "adaption"
SLOTS = ("morning", "afternoon", "evening", "night")

# ----------------------------------------------------------------- vocab (train / test disjoint names)
TAB_TRAIN = ["Pan 40", "Dolo 650", "Augmentin 625", "Metfor 500", "Amlong 5", "Telma 40", "Zerodol SP", "Montair LC",
             "Cetzine", "Rantac 150", "Ecosprin 75", "Atorva 10", "Glycomet GP1", "Shelcal 500", "Limcee",
             "Azithral 500", "Combiflam", "Thyronorm 50", "Losar 25", "Allegra 120", "Paracip 500", "Febrex Plus",
             "Nexpro 40", "Becosules", "Ondem 4", "Metrogyl 400", "Cifran 500", "Domstal", "Levocet", "Stamlo 5",
             # generic names with written strengths: "mg" is never a dose count
             "Amlodipine 5mg", "Metoprolol 50 mg", "Sertraline 50mg", "Glimepiride 2mg", "Atorvastatin 20 mg",
             "Pantoprazole 40mg", "Cetirizine 10mg", "Metformin 500 mg", "Losartan 50mg", "Clopidogrel 75mg",
             "Ondansetron 4 mg", "Prednisolone 10mg", "Levothyroxine 50 mcg", "Montelukast 10mg", "Telmisartan 40 mg",
             "Paracetamol 650mg", "Amoxicillin 500mg", "Azithromycin 500 mg", "Doxycycline 100mg", "Ranitidine 150 mg"]
TAB_TEST = ["Razo 20", "Calpol 500", "Moxikind CV 625", "Gluconorm G1", "Cilacar 10", "Olmezest 20", "Hifenac P",
            "Duolin", "Okacet", "Pantocid 40", "Deplatt 75", "Rosuvas 10", "Zincovit", "Neurobion Forte", "Vomikind 4",
            "Bisoprolol 5mg", "Rosuvastatin 10 mg", "Esomeprazole 40mg", "Fexofenadine 120mg", "Gliclazide 80 mg",
            "Escitalopram 10mg", "Cefixime 200mg", "Ibuprofen 400 mg"]
CAP_TRAIN = ["Omez 20", "Becosules", "Pantop D", "Doxy 100", "Mox 500", "Evion 400", "Ampoxin 500", "Rabekind DSR",
             "Omeprazole 20mg", "Venlafaxine 75 mg", "Clindamycin 300mg", "Pregabalin 75mg"]
CAP_TEST = ["Nexpro RD", "Sporlac", "Ampilox", "Supradyn", "Duloxetine 30mg"]
SYP_TRAIN = ["Ascoril LS", "Benadryl", "Crocin DS", "Grilinctus", "Calpol 250", "Meftal P", "Zinconia", "Cremaffin"]
SYP_TEST = ["Delcon", "Levolin", "Tusq DX", "Ibugesic Plus"]

PREFIX = {"tablet": ["Tab", "Tab.", "TAB", "Tab", "Tablet"], "capsule": ["Cap", "Cap.", "CAP"],
          "syrup": ["Syp", "Syp.", "Syr", "SYP", "Syrup"]}

FOOD = {
    "before_food": [("AC", "en"), ("before food", "en"), ("BBF", "en"), ("khane se pehle", "hi"),
                    ("खाने से पहले", "hi_script"), ("உணவுக்கு முன்", "ta_script"), ("sapadukku munnadi", "ta")],
    "after_food": [("PC", "en"), ("after food", "en"), ("after meals", "en"), ("khane ke baad", "hi"),
                   ("खाने के बाद", "hi_script"), ("உணவுக்குப் பின்", "ta_script"), ("sapadukku apram", "ta")],
    "with_food": [("with food", "en"), ("khane ke saath", "hi")],
    "any": [("any time", "en")],
}
# Phrasings kept OUT of training, used only in the test set.
FOOD_TEST_ONLY = {"before_food": [("before meals", "en"), ("khali pet", "hi")],
                  "after_food": [("bhojan ke baad", "hi"), ("சாப்பிட்ட பின்", "ta_script")]}

TIME_WORDS = {
    "hi": ("subah", "dopahar", "shaam", "raat"),
    "hi_script": ("सुबह", "दोपहर", "शाम", "रात"),
    "ta": ("kaalai", "madhiyam", "maalai", "iravu"),
    "ta_script": ("காலை", "மதியம்", "மாலை", "இரவு"),
}


def fmt(q: float) -> str:
    return {0.5: "½", 0.25: "¼"}.get(q, str(int(q)) if q == int(q) else str(q))


# ----------------------------------------------------------------- rendering
def render_dose(slots, form, rng, lang, test):
    """-> (text, style, uses_bd). slots are fixed; only the wording varies."""
    m, a, e, n = slots
    nz = [v for v in slots if v]
    q = nz[0] if nz and all(v == nz[0] for v in nz) else None
    liquid = form == "syrup"
    unit = "ml" if liquid else rng.choice(["tab", "tabs"] if form == "tablet" else ["cap"])
    pattern_set = tuple(bool(v) for v in slots)
    options = []
    abbrev = {(True, False, False, False): "OD", (True, False, False, True): "BD",
              (True, True, False, True): "TDS", (False, False, False, True): "HS"}.get(pattern_set)
    if q is not None and abbrev:
        if liquid:
            options.append((f"{fmt(q)} ml {abbrev}", "abbrev", abbrev == "BD"))
        elif q == 1:
            options.append((abbrev, "abbrev", abbrev == "BD"))
        else:
            options.append((f"{fmt(q)} {unit} {abbrev}", "abbrev", abbrev == "BD"))
    if not liquid:
        zero = rng.choice(["0", "0", "x"])
        if e == 0:
            p3 = "-".join(fmt(v) if v else zero for v in (m, a, n))
            options.append((p3 if rng.random() < .8 else p3.replace("-", " - "), "pattern3", False))
        p4 = "-".join(fmt(v) if v else zero for v in slots)
        options.append((p4, "pattern4", False))
    if lang in TIME_WORDS:
        words = TIME_WORDS[lang]
        parts = [f"{words[i]} {fmt(v)}" + (" ml" if liquid else "") for i, v in enumerate(slots) if v]
        options.append((", ".join(parts), "words", False))
    elif q is not None and not liquid and not test:
        en = ("in the morning", "in the afternoon", "in the evening", "at night")
        word = "tablet" if form == "tablet" else "capsule"
        parts = [f"{fmt(v)} {word}{'s' if v > 1 else ''} {en[i]}" for i, v in enumerate(slots) if v]
        options.append(("Take " + " and ".join(parts), "sentence", False))
    elif liquid and not test:
        en = ("in the morning", "in the afternoon", "in the evening", "at night")
        parts = [f"{fmt(v)} ml {en[i]}" for i, v in enumerate(slots) if v]
        options.append((" and ".join(parts), "sentence", False))
    elif liquid and test:
        en = ("morning", "afternoon", "evening", "night")
        parts = [f"{fmt(v)} ml {en[i]}" for i, v in enumerate(slots) if v]
        options.append((" + ".join(parts), "plus", False))  # held-out style
    weight = {"pattern3": 4, "pattern4": 2, "abbrev": 4, "words": 3, "sentence": 1, "plus": 2}
    return rng.choices(options, [weight[o[1]] for o in options])[0]


def render_duration(days, approx, lang, rng, test):
    if days is None:
        return None
    if approx:
        months = days // 30
        return rng.choice([f"x {months} month" + ("s" if months > 1 else ""), f"for {months} months" if months > 1
                           else "for 1 month", f"{months} mahine" if lang.startswith("hi") else f"x {months} mths"])
    opts = [f"x {days} days", f"x{days}d", f"for {days} days", f"x {days} d"]
    if days % 7 == 0:
        w = days // 7
        opts += [f"x {w} week" + ("s" if w > 1 else ""), f"x {w} wk" + ("s" if w > 1 else "")]
        if w == 1:
            opts.append("for 1 week")
    if days < 7:
        opts.append(f"x {days}/7")
    if lang.startswith("hi"):
        opts += [f"{days} din"] if lang == "hi" else [f"{days} दिन"]
    if lang.startswith("ta"):
        opts += [f"{days} naal"] if lang == "ta" else [f"{days} நாட்கள்"]
    if test:
        opts.append(f"({days} days)")  # held-out style
    return rng.choice(opts)


def sample_truth(rng, test):
    form = rng.choices(["tablet", "capsule", "syrup"], [70, 15, 15])[0]
    names = {"tablet": (TAB_TEST if test else TAB_TRAIN), "capsule": (CAP_TEST if test else CAP_TRAIN),
             "syrup": (SYP_TEST if test else SYP_TRAIN)}[form]
    prn = rng.random() < 0.1
    if prn:
        slots = (None,) * 4
    else:
        pat = rng.choice([(1, 0, 0, 1), (1, 0, 0, 1), (1, 0, 0, 0), (1, 1, 0, 1), (0, 0, 0, 1), (1, 0, 1, 0),
                          (1, 1, 1, 1), (0, 1, 0, 0), (1, 0, 0, 1)])
        if form == "syrup":
            q = rng.choice([2.5, 5, 5, 10])
        else:
            q = rng.choices([1, 2, 0.5], [85, 8, 7])[0]
        slots = tuple(float(q * v) for v in pat)
    food = rng.choices([None, "before_food", "after_food", "with_food", "any"], [30, 28, 32, 6, 4])[0]
    r = rng.random()
    if r < 0.18:
        days, approx = None, False
    elif r < 0.25 and not prn:
        days, approx = 30 * rng.choice([1, 2, 3, 6]), True
    else:
        days, approx = rng.choice([3, 5, 5, 7, 7, 10, 14, 15, 21, 30]), False
    lang = rng.choices(["en", "hi", "hi_script", "ta", "ta_script"], [50, 15, 10, 15, 10])[0]
    maxpd = float(rng.choice([2, 3, 4])) if prn and form != "syrup" and rng.random() < 0.4 else None
    return dict(name=rng.choice(names), form=form, slots=slots, food=food, days=days, approx=approx,
                prn=prn, lang=lang, maxpd=maxpd)


def build(t, rng, test):
    """Truth -> (text, label, meta)."""
    form, lang = t["form"], t["lang"]
    prefix = rng.choice(PREFIX[form])
    parts = [f"{prefix} {t['name']}"]
    uses_bd = False
    unit_written = True
    if t["prn"]:
        unit = "ml" if form == "syrup" else ("tab" if form == "tablet" else "cap")
        q = rng.choice(["1", "5"]) if form == "syrup" else "1"
        word = rng.choice(["SOS", "SOS", "PRN", "if required"] + (["zaroorat ho to"] if lang.startswith("hi") else []))
        with_qty = rng.random() < .6
        parts.append(f"{q} {unit} {word}" if with_qty else word)
        unit_written = with_qty or form != "syrup"   # a syrup's ml must be written to be known
        if t["maxpd"]:
            parts.append(rng.choice([f"max {fmt(t['maxpd'])}/day", f"not more than {fmt(t['maxpd'])} a day"]))
        style = "prn"
        dose_lang = "en" if word != "zaroorat ho to" else "hi"
    else:
        dose, style, uses_bd = render_dose(t["slots"], form, rng, lang, test)
        parts.append(dose)
        dose_lang = lang if style == "words" else "en"
    food_lang = None
    if t["food"]:
        pool = FOOD[t["food"]] + (FOOD_TEST_ONLY.get(t["food"], []) if test else [])
        if lang != "en":
            pool = [p for p in pool if p[1] == lang] or pool
        word, food_lang = rng.choice(pool)
        parts.append(word)
    dur = render_duration(t["days"], t["approx"], lang, rng, test)
    if dur:
        parts.append(dur)
    if rng.random() < 0.15 and not test:
        parts[1:] = [", ".join(parts[1:])]
    text = " ".join(parts)

    # ---- label, from the truth (and the contract's flag rules)
    flags = []
    if t["food"] is None:
        flags.append(("food_relation", "ambiguous_food_relation"))
    elif uses_bd:
        flags.append(("food_relation", "low_confidence"))       # shared rule: BD rows always flag food
    if t["days"] is None or t["approx"]:
        flags.append(("duration_days", "ambiguous_duration"))
    if not unit_written:
        flags.append(("dose_unit", "ambiguous_dose"))
    flagged, codes = [], []
    for f, c in flags:
        flagged.append(f) if f not in flagged else None
        codes.append(c) if c not in codes else None
    reason = None
    if flags:
        bits = []
        if "food_relation" in flagged:
            bits.append("food relation not stated" if t["food"] is None else "BD row: confirm food relation")
        if "dose_unit" in flagged:
            bits.append("syrup amount not written")
        if "duration_days" in flagged:
            bits.append("duration not stated" if t["days"] is None
                        else f"{t['days']} days is approximate; prescription gives months")
        reason = "; ".join(bits).capitalize() + "."
    unit = {"tablet": "tablet", "capsule": "capsule", "syrup": "ml"}[form] if unit_written else None
    label = {
        "medicine_name": t["name"], "form": form,
        "dosage": dict(zip(SLOTS, t["slots"])),
        "dose_unit": unit, "food_relation": t["food"], "duration_days": t["days"],
        "as_needed": t["prn"], "max_per_day": t["maxpd"],
        "needs_pharmacist": bool(flagged), "reason_codes": codes, "reason_text": reason, "flagged_fields": flagged,
    }
    langs = {lang if style == "words" else None, food_lang if food_lang != "en" else None, dose_lang if dose_lang != "en" else None}
    langs.discard(None)
    line_lang = "mixed" if len(langs) > 1 else (langs.pop() if langs else "en")
    line_lang = {"hi_script": "hi", "ta_script": "ta"}.get(line_lang, line_lang)
    return text, label, {"style": style, "lang": line_lang, "kind": "generated"}


# ----------------------------------------------------------------- hand-written ambiguous cases
def flag_label(name, form, unit, slots, food, days, prn, flagged_codes, reason, maxpd=None):
    flagged, codes = [], []
    for f, c in flagged_codes:
        flagged.append(f) if f not in flagged else None
        codes.append(c) if c not in codes else None
    return {"medicine_name": name, "form": form, "dosage": dict(zip(SLOTS, slots)), "dose_unit": unit,
            "food_relation": food, "duration_days": days, "as_needed": prn, "max_per_day": maxpd,
            "needs_pharmacist": True, "reason_codes": codes, "reason_text": reason, "flagged_fields": flagged}


N4 = (None,) * 4
DUR = ("duration_days", "ambiguous_duration")
FOODQ = ("food_relation", "ambiguous_food_relation")
AMBIGUOUS_TRAIN = [
    ("Tab Pan 40 1-?-1 PC x 5 days", flag_label("Pan 40", "tablet", "tablet", (1.0, None, 0.0, 1.0), "after_food", 5, False,
     [("dosage", "illegible_dose")], "Middle dose position unreadable.")),
    ("Tab Dolo 650 1-0-? x 3 days AC", flag_label("Dolo 650", "tablet", "tablet", (1.0, 0.0, 0.0, None), "before_food", 3, False,
     [("dosage", "illegible_dose")], "Night dose position unreadable.")),
    ("Tab Amlong 5 twice a day x 30 days", flag_label("Amlong 5", "tablet", "tablet", N4, None, 30, False,
     [("dosage", "ambiguous_dose"), FOODQ], "Twice a day does not fix the times; food relation not stated.")),
    ("Tab Combiflam 1 tab Q8H x 3 days PC", flag_label("Combiflam", "tablet", "tablet", N4, "after_food", 3, False,
     [("dosage", "unrecognized_shorthand")], "Every 8 hours cannot be mapped to morning, afternoon, evening, night.")),
    ("Syp Ascoril LS TDS x 5 days", flag_label("Ascoril LS", "syrup", None, N4, None, 5, False,
     [("dosage", "ambiguous_dose"), ("dose_unit", "ambiguous_dose"), FOODQ], "Syrup amount not written; food relation not stated.")),
    ("Tab Metfor 500 2 tabs 1-0-3 PC x 30 days", flag_label("Metfor 500", "tablet", "tablet", (2.0, 0.0, 0.0, None), "after_food", 30, False,
     [("dosage", "conflicting_instructions")], "Written quantity and dose pattern disagree for night.")),
    ("Tab Am??cillin 500 1-0-1 PC x 5 days", flag_label("Am??cillin 500", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "after_food", 5, False,
     [("medicine_name", "illegible_name")], "Medicine name partly unreadable.")),
    ("Tab Telma 40 BD then OD x 10 days", flag_label("Telma 40", "tablet", "tablet", N4, None, 10, False,
     [("dosage", "conflicting_instructions"), FOODQ], "Schedule changes over time; food relation not stated.")),
    ("Tab Zerodol SP as directed", flag_label("Zerodol SP", "tablet", "tablet", N4, None, None, None,
     [("dosage", "ambiguous_dose"), ("as_needed", "ambiguous_dose"), FOODQ, DUR], "No schedule written; food and duration not stated.")),
    ("Caladryl lotion apply twice daily", flag_label("Caladryl lotion", None, None, N4, None, None, False,
     [("form", "unclear_form"), ("dose_unit", "ambiguous_dose"), ("dosage", "ambiguous_dose"), FOODQ, DUR],
     "Lotion cannot be expressed as a tablet or syrup schedule.")),
    ("Tab Cetzine 1 or 2 at night x 5 days", flag_label("Cetzine", "tablet", "tablet", (0.0, 0.0, 0.0, None), None, 5, False,
     [("dosage", "ambiguous_dose"), FOODQ], "Night quantity given as 1 or 2; food relation not stated.")),
    ("Tab Atorva 10 0-0-1 PC. Days supply: 30", flag_label("Atorva 10", "tablet", "tablet", (0.0, 0.0, 0.0, 1.0), "after_food", None, False,
     [DUR], "Days supply is not a treatment duration.")),
    ("Tab Rantac 150 1-0-1 AC. Rest for 4 days", flag_label("Rantac 150", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "before_food", None, False,
     [DUR], "Rest advice is not a medicine duration.")),
    ("Tab Ecosprin 75 0-1-0 AC PC x 30 days", flag_label("Ecosprin 75", "tablet", "tablet", (0.0, 1.0, 0.0, 0.0), None, 30, False,
     [("food_relation", "conflicting_instructions")], "Both before and after food are written.")),
    ("Tab Montair LC 1-1-1 BD x 5 days", flag_label("Montair LC", "tablet", "tablet", (1.0, 1.0, 0.0, 1.0), None, 5, False,
     [("dosage", "conflicting_instructions"), FOODQ], "Pattern 1-1-1 contradicts BD; food relation not stated.")),
    ("Tab Glycomet GP1 1-0-1 PC x 5 days x 7 days", flag_label("Glycomet GP1", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "after_food", None, False,
     [DUR, ("duration_days", "conflicting_instructions")], "Two different durations are written.")),
    ("Tab Thyronorm 50 1-0-0 empty stomach, continue", flag_label("Thyronorm 50", "tablet", "tablet", (1.0, 0.0, 0.0, 0.0), "before_food", None, False,
     [DUR], "Continue is open-ended; no duration.")),
    ("Tab Azithral 500 OD x 3 days ?C", flag_label("Azithral 500", "tablet", "tablet", (1.0, 0.0, 0.0, 0.0), None, 3, False,
     [("food_relation", "ambiguous_food_relation")], "Food annotation unreadable.")),
    ("Tab Losar 25 1-0-0 x ? days PC", flag_label("Losar 25", "tablet", "tablet", (1.0, 0.0, 0.0, 0.0), "after_food", None, False,
     [DUR], "Duration digit unreadable.")),
    ("Tab Shelcal 500 1-?-? khane ke baad 30 din", flag_label("Shelcal 500", "tablet", "tablet", (1.0, None, 0.0, None), "after_food", 30, False,
     [("dosage", "illegible_dose")], "Two dose positions unreadable.")),
    ("Cap Doxy 100 1-0-1 x 7 days, then 1-0-0 x 7 days", flag_label("Doxy 100", "capsule", "capsule", N4, None, None, False,
     [("dosage", "conflicting_instructions"), FOODQ, DUR], "Tapering schedule; needs a pharmacist to set it up.")),
    ("Syp Benadryl 5 ml at night or when coughing", flag_label("Benadryl", "syrup", "ml", N4, None, None, None,
     [("dosage", "conflicting_instructions"), ("as_needed", "conflicting_instructions"), FOODQ, DUR],
     "Fixed night dose and as-needed both written.")),
    ("Tab Ondem 4 SOS रात 1", flag_label("Ondem 4", "tablet", "tablet", N4, None, None, None,
     [("dosage", "conflicting_instructions"), ("as_needed", "conflicting_instructions"), FOODQ, DUR],
     "SOS and a fixed night dose are both written.")),
    ("Tab Metrogyl 400 kaalai 1 iravu ? sapadukku apram 5 naal", flag_label("Metrogyl 400", "tablet", "tablet",
     (1.0, 0.0, 0.0, None), "after_food", 5, False, [("dosage", "illegible_dose")], "Night dose unreadable.")),
    ("Tab ???? 1-0-1 PC x 5 days", flag_label(None, "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "after_food", 5, False,
     [("medicine_name", "illegible_name")], "Medicine name unreadable.")),
    ("1-0-1 PC x 5 days", flag_label(None, None, None, (1.0, 0.0, 0.0, 1.0), "after_food", 5, False,
     [("medicine_name", "illegible_name"), ("form", "unclear_form"), ("dose_unit", "ambiguous_dose")],
     "No medicine name or form on this line.")),
    ("Inj Insulin 10 units before breakfast", flag_label("Insulin", "injection", "unit", N4, "before_food", None, False,
     [("dosage", "ambiguous_dose"), DUR, ("form", "low_confidence")], "Injection doses need a pharmacist; outside oral scope.")),
    ("Tab Allegra 120 1-0-1 x 1 month", flag_label("Allegra 120", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), None, 30, False,
     [FOODQ, DUR], "Food relation not stated; 30 days is approximate, prescription gives a month.")),
    ("Tab Paracip 500 1-0-1-1-1 PC x 3 days", flag_label("Paracip 500", "tablet", "tablet", N4, "after_food", 3, False,
     [("dosage", "unrecognized_shorthand")], "Five-position pattern cannot be mapped to four times of day.")),
    ("Tab Levocet 1-0-1 ½ PC x 5 days", flag_label("Levocet", "tablet", "tablet", (None, 0.0, 0.0, None), "after_food", 5, False,
     [("dosage", "conflicting_instructions")], "Stray half beside the pattern; quantity unclear.")),
    ("Tab Domstal 1-0-1 AC x 5 days (Dr to review)", flag_label("Domstal", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "before_food", 5, False,
     [("dosage", "low_confidence")], "Prescriber asked for review; confirm before dispensing.")),
    ("Tab Stamlo 5 0-0-1 खाने से पहले लगातार", flag_label("Stamlo 5", "tablet", "tablet", (0.0, 0.0, 0.0, 1.0), "before_food", None, False,
     [DUR], "Continue indefinitely; no duration.")),
    ("Cap Evion 400 OD x 30 days PC, max 2/day", flag_label("Evion 400", "capsule", "capsule", (1.0, 0.0, 0.0, 0.0), "after_food", 30, False,
     [("max_per_day", "conflicting_instructions")], "A maximum is written for a fixed once-daily dose; confirm.", maxpd=2.0)),
    ("Tab Febrex Plus 1-0-1 PC x 3 days [crossed out]", flag_label("Febrex Plus", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "after_food", 3, False,
     [("medicine_name", "low_confidence")], "Possible cancellation; confirm whether medicine is active.")),
    ("Syp Crocin DS 5 ml Q6H if fever x 3 days", flag_label("Crocin DS", "syrup", "ml", N4, None, 3, True,
     [("as_needed", "low_confidence"), FOODQ], "Every 6 hours if fever: as-needed with an interval; confirm with pharmacist.")),
    ("Tab Becosules 1-0-0 PC x 2-3 weeks", flag_label("Becosules", "tablet", "tablet", (1.0, 0.0, 0.0, 0.0), "after_food", None, False,
     [DUR], "Duration given as a range.")),
    ("Tab Nexpro 40 1 BD-AC x 14 days", flag_label("Nexpro 40", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "before_food", 14, False,
     [("food_relation", "low_confidence")], "BD row: confirm food relation.")),
    ("Tab Cifran 500 1-0-1 x 5 days c food", flag_label("Cifran 500", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), None, 5, False,
     [FOODQ], "Unclear food abbreviation.")),
]
AMBIGUOUS_TEST = [
    ("Tab Razo 20 1-?-0 AC x 14 days", flag_label("Razo 20", "tablet", "tablet", (1.0, None, 0.0, 0.0), "before_food", 14, False,
     [("dosage", "illegible_dose")], "Middle dose position unreadable.")),
    ("Tab Calpol 500 thrice daily x 3 days", flag_label("Calpol 500", "tablet", "tablet", N4, None, 3, False,
     [("dosage", "ambiguous_dose"), FOODQ], "Thrice daily does not fix the times; food relation not stated.")),
    ("Syp Delcon TDS x 5 d", flag_label("Delcon", "syrup", None, N4, None, 5, False,
     [("dosage", "ambiguous_dose"), ("dose_unit", "ambiguous_dose"), FOODQ], "Syrup amount not written; food relation not stated.")),
    ("Tab Pantocid 40 1-0-1 PC. Dispense: 10", flag_label("Pantocid 40", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "after_food", None, False,
     [DUR], "Dispense quantity is not a treatment duration.")),
    ("Tab Cilacar 10 1-1-1 BD", flag_label("Cilacar 10", "tablet", "tablet", (1.0, 1.0, 0.0, 1.0), None, None, False,
     [("dosage", "conflicting_instructions"), FOODQ, DUR], "Pattern 1-1-1 contradicts BD; food and duration not stated.")),
    ("Tab Hif?nac P 1-0-1 PC x 5 days", flag_label("Hif?nac P", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "after_food", 5, False,
     [("medicine_name", "illegible_name")], "Medicine name partly unreadable.")),
    ("Cap Sporlac 1 Q12H x 5 days", flag_label("Sporlac", "capsule", "capsule", N4, None, 5, False,
     [("dosage", "unrecognized_shorthand"), FOODQ], "Every 12 hours cannot be mapped to times of day; food not stated.")),
    ("Tab Duolin 0-0-1 सुबह भी x 7 days", flag_label("Duolin", "tablet", "tablet", (None, 0.0, 0.0, 1.0), None, 7, False,
     [("dosage", "conflicting_instructions"), FOODQ], "Note adds a morning dose to a night-only pattern.")),
    ("Tab Rosuvas 10 0-0-1 PC continue", flag_label("Rosuvas 10", "tablet", "tablet", (0.0, 0.0, 0.0, 1.0), "after_food", None, False,
     [DUR], "Continue is open-ended; no duration.")),
    ("Tab Vomikind 4 SOS iravu 1", flag_label("Vomikind 4", "tablet", "tablet", N4, None, None, None,
     [("dosage", "conflicting_instructions"), ("as_needed", "conflicting_instructions"), FOODQ, DUR],
     "SOS and a fixed night dose are both written.")),
    ("Tab Gluconorm G1 1-0-1 AC x 1-2 months", flag_label("Gluconorm G1", "tablet", "tablet", (1.0, 0.0, 0.0, 1.0), "before_food", None, False,
     [DUR], "Duration given as a range.")),
    ("Tab ?????? 0-0-1 x 10 days", flag_label(None, "tablet", "tablet", (0.0, 0.0, 0.0, 1.0), None, 10, False,
     [("medicine_name", "illegible_name"), FOODQ], "Medicine name unreadable; food relation not stated.")),
]


def example(text, label):
    return {"messages": [{"role": "system", "content": LINE_PROMPT},
                         {"role": "user", "content": text},
                         {"role": "assistant", "content": json.dumps(label, ensure_ascii=False)}]}


def validate(text, label):
    Medicine.model_validate(dict(label, line_index=1, source_line=text,
                                 evidence={k: None for k in ("medicine_name", "dosage", "food_relation", "duration_days", "as_needed")}))


def make(n, seed, test):
    rng = random.Random(seed)
    rows, seen = [], set()
    while len(rows) < n:
        text, label, meta = build(sample_truth(rng, test), rng, test)
        if text.lower() in seen:
            continue
        seen.add(text.lower())
        validate(text, label)
        rows.append((text, label, meta))
    return rows


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    train = make(int(__import__("os").getenv("N_TRAIN", "1200")), 20261214, test=False)
    test = make(90, 777, test=True)
    for text, label in AMBIGUOUS_TRAIN * 3:   # repeated: hand-written "flag it" lines stay ~9% of training
        validate(text, label)
        train.append((text, label, {"style": "ambiguous", "lang": "mixed" if any(ord(c) > 127 for c in text) else "en", "kind": "ambiguous"}))
    for text, label in AMBIGUOUS_TEST:
        validate(text, label)
        test.append((text, label, {"style": "ambiguous", "lang": "mixed" if any(ord(c) > 127 for c in text) else "en", "kind": "ambiguous"}))
    random.Random(1).shuffle(train)

    train_text = {t.lower() for t, _, _ in train}
    leaks = [t for t, _, _ in test if t.lower() in train_text]
    assert not leaks, f"test lines also in train: {leaks[:3]}"
    train_names = {(l["medicine_name"] or "").lower() for _, l, _ in train}
    shared = {(l["medicine_name"] or "").lower() for _, l, _ in test} & train_names - {""}
    assert not shared, f"medicine names in both train and test: {sorted(shared)}"

    with open(OUT / "train.jsonl", "w", encoding="utf-8") as f:
        for text, label, _ in train:
            f.write(json.dumps(example(text, label), ensure_ascii=False) + "\n")
    with open(OUT / "test.jsonl", "w", encoding="utf-8") as f:
        for text, label, _ in test:
            f.write(json.dumps(example(text, label), ensure_ascii=False) + "\n")
    with open(OUT / "train.csv", "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["prompt", "completion", "kind", "lang"])
        for text, label, meta in train:
            w.writerow([text, json.dumps(label, ensure_ascii=False), meta["kind"], meta["lang"]])
    (OUT / "test_lines.json").write_text(json.dumps(
        [{"id": f"t{i:03d}", "text": t, "label": l, **m} for i, (t, l, m) in enumerate(test, 1)],
        ensure_ascii=False, indent=1), encoding="utf-8")

    def stats(rows):
        return {"n": len(rows), "kind": Counter(m["kind"] for _, _, m in rows),
                "lang": Counter(m["lang"] for _, _, m in rows), "style": Counter(m["style"] for _, _, m in rows),
                "needs_pharmacist": sum(l["needs_pharmacist"] for _, l, _ in rows)}
    summary = {"train": stats(train), "test": stats(test)}
    (OUT / "summary.json").write_text(json.dumps(summary, indent=1, default=dict), encoding="utf-8")
    print(json.dumps(summary, indent=1, default=dict))


if __name__ == "__main__":
    main()
