"""
Spoken instructions, built ONLY from the pharmacist-approved values of one medicine.

Fixed templates per language (en / hi). No model writes, translates or "fixes" anything here:
the medicine name is spoken exactly as the pharmacist approved it, numbers become number words from
the tables below, everything else comes from a closed list of phrases.

TEMPLATE_STATUS says whether a native speaker has signed off each language. The plan requires a review
before real patients hear them; the pharmacist preview exists so they can check every sentence.
"""
from __future__ import annotations

SLOTS = ("morning", "afternoon", "evening", "night")
TEMPLATE_VERSION = 1
TEMPLATE_STATUS = {"en": "draft, needs review", "hi": "draft, needs native-speaker review"}

HI_NUM = ["शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस", "ग्यारह", "बारह", "तेरह",
          "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस", "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस",
          "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस", "तीस", "इकतीस"]
EN_NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
          "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"]

T = {
    "en": {
        "slot": {"morning": "In the morning", "afternoon": "In the afternoon", "evening": "In the evening",
                 "night": "At night"},
        "unit": {"tablet": ("tablet", "tablets"), "capsule": ("capsule", "capsules"), "ml": ("millilitre", "millilitres"),
                 "drops": ("drop", "drops"), "puff": ("puff", "puffs"), "application": ("application", "applications"),
                 "unit": ("unit", "units")},
        "half": "half a {u}", "quarter": "a quarter {u}",
        "food": {"before_food": "Take it before food.", "after_food": "Take it after food.",
                 "with_food": "Take it with food.", "any": ""},
        "days": "Take it for {n} days.", "day1": "Take it for one day.",
        "sos": "Take it only when needed.", "max": "Not more than {n} times in a day.",
        "intro": "{name}.",
    },
    "hi": {
        "slot": {"morning": "सुबह", "afternoon": "दोपहर को", "evening": "शाम को", "night": "रात को"},
        "unit": {"tablet": ("गोली", "गोलियाँ"), "capsule": ("कैप्सूल", "कैप्सूल"), "ml": ("मिलीलीटर", "मिलीलीटर"),
                 "drops": ("बूँद", "बूँदें"), "puff": ("पफ़", "पफ़"), "application": ("बार लगाएँ", "बार लगाएँ"),
                 "unit": ("यूनिट", "यूनिट")},
        "half": "आधी {u}", "quarter": "चौथाई {u}",
        "food": {"before_food": "खाने से पहले लें।", "after_food": "खाने के बाद लें।",
                 "with_food": "खाने के साथ लें।", "any": ""},
        "days": "{n} दिन तक लें।", "day1": "एक दिन लें।",
        "sos": "सिर्फ़ ज़रूरत होने पर लें।", "max": "एक दिन में {n} बार से ज़्यादा न लें।",
        "intro": "{name}।",
    },
}

LANGUAGES = tuple(T)


def number(n: float, lang: str) -> str:
    table = {"en": EN_NUM, "hi": HI_NUM}[lang]
    if float(n).is_integer() and 0 <= int(n) < len(table):
        return table[int(n)]
    return f"{n:g}"      # outside the tables: digits (the voice reads them; rare for doses and days)


def amount(q: float, unit: str, lang: str) -> str:
    t = T[lang]
    one, many = t["unit"].get(unit) or t["unit"]["unit"]
    if q == 0.5:
        return t["half"].format(u=one)
    if q == 0.25:
        return t["quarter"].format(u=one)
    return f"{number(q, lang)} {one if q == 1 else many}"


def script(med: dict, lang: str) -> str:
    """One medicine's spoken instruction from its approved values. Raises KeyError for an unknown language."""
    t = T[lang]
    name = str(med.get("medicine_name") or "").strip()
    unit = med.get("dose_unit") or med.get("form") or "tablet"
    parts = [t["intro"].format(name=name)] if name else []
    if med.get("as_needed"):
        parts.append(t["sos"])
        if med.get("max_per_day"):
            parts.append(t["max"].format(n=number(med["max_per_day"], lang)))
    else:
        doses = [(s, (med.get("dosage") or {}).get(s) or 0) for s in SLOTS]
        comma = "," if lang == "en" else ""
        end = "।" if lang == "hi" else "."
        for s_, q in doses:
            if q > 0:
                parts.append(f"{t['slot'][s_]}{comma} {amount(q, unit, lang)}{end}")
    food = t["food"].get(med.get("food_relation") or "any", "")
    if food:
        parts.append(food)
    days = med.get("duration_days")
    if days and not med.get("as_needed"):
        parts.append(t["day1"] if days == 1 else t["days"].format(n=number(days, lang)))
    return " ".join(parts)
