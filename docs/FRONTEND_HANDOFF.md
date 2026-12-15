# Frontend handoff: Dawai Dost API

The backend is ready. Build the screens against it. Two screens call it:
**pharmacist verify** (desktop or phone) and **patient plan** (phone, opened from the QR code).

## 1. Run the backend (no API keys needed for UI work)

```bash
pip install -r requirements.txt
python run_api.py                       # http://localhost:5000
```

**Replay mode** returns real recorded data with no keys and no waiting. Use it while building:

```bash
curl -X POST "http://localhost:5000/api/prescriptions?replay=6&without_adaption=1"
```

- `replay=6` uses saved Gemini runs for test image 6. Images 4 and 6 have replay data.
- `without_adaption=1` is for development only. The answer then says `"reduced_gate": true`.
  Without it, every field shows `incomplete` until the Adaption model is connected.
- CORS is open (`*`), so a Vite dev server on another port can call it.
- Test image 6 shows a real patient's details. Use it on your machine only, never in the demo or the repo.

## 2. Endpoints

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/prescriptions` | multipart, field `image` (png/jpg/webp/heic, ≤10 MB) | review state (below), 201. **Live mode takes 20–60 s**: show a progress state |
| POST | `/api/prescriptions?replay=6&without_adaption=1` | none | review state, instant |
| GET | `/api/prescriptions/<review_id>` | | review state |
| GET | `/api/prescriptions/<review_id>/image` | | the photo, for crops |
| POST | `/api/prescriptions/<review_id>/decide` | `{"line_index":1,"field":"food_relation","value":"after_food"}` or `{"line_index":1,"field":"dosage.night","use_reader":"rules_parser"}` | review state |
| POST | `/api/prescriptions/<review_id>/acknowledge` | `{"line_index":1}` | review state |
| POST | `/api/prescriptions/<review_id>/remove` | `{"line_index":1,"reason":"struck through"}` | review state |
| POST | `/api/prescriptions/<review_id>/approve` | `{"pharmacist_id":"ph1","language":"hi"}` | `{"plan_id":"...","review":{...}}` |
| GET | `/api/plans/<plan_id>` | | **patient plan, no text** |

Errors are always `{"error": "..."}` with status 400 or 404. Show the message to the pharmacist.

## 3. Review state (pharmacist screen)

Real response, trimmed:

```json
{
 "review_id": "0PFZQp7w",
 "can_approve": false,
 "pending_fields": [{"line_index": 1, "field": "dosage.morning"}],
 "pending_acknowledgements": [1, 2, 3, 4],
 "problems": ["line 1: dosage.morning not reviewed"],
 "languages": ["hi", "ta"],
 "gate": {
  "all_green": false, "flagged_fields": 9, "incomplete_fields": 0, "reduced_gate": true,
  "lines": [{
   "line_index": 2, "status": "red",
   "line_reasons": ["Reader safety flag: gemini_run1, ... asked for a pharmacist check."],
   "source_lines": {"rules_parser": "Syp DELCON 3 mL TDS x 5 d"},
   "fields": [
    {"field": "dosage.morning", "status": "agree", "value": 3.0,
     "votes": {"gemini_run1": 3.0, "gemini_run2": 3.0, "gemini_run3": 3.0, "rules_parser": 3.0},
     "evidence": {"ymin": 645, "xmin": 458, "ymax": 677, "xmax": 769}, "evidence_from": "gemini_run1",
     "reasons": []},
    {"field": "food_relation", "status": "flag", "value": null,
     "votes": {"gemini_run1": null, "...": null},
     "evidence": null, "reasons": ["Flagged by gemini_run1, gemini_run2, gemini_run3, rules_parser."]}
   ]
  }]
 }
}
```

Each line has 11 fields: `medicine_name, form, dosage.morning, dosage.afternoon, dosage.evening,
dosage.night, dose_unit, food_relation, duration_days, as_needed, max_per_day`.

- `status`: `agree` (green), `flag` (red, readers disagree or someone flagged it), `incomplete`
  (a reader was unavailable). `flag` and `incomplete` both need a decision.
- `votes`: what each reader read. Show them so the pharmacist can pick one (`use_reader`) or type a value.
- Line `status`: `green` | `red` | `incomplete`. `line_reasons` are the reasons to show at the top of the card.

**Allowed values for `decide`**
- `form`: tablet, capsule, syrup, drops, ointment, injection, inhaler, other
- `dose_unit`: tablet, capsule, ml, drops, puff, application, unit
- `food_relation`: before_food, after_food, with_food, any
- `dosage.*`: number 0–20 per intake (0 = no dose then), or null only if `as_needed` is true
- `duration_days`: whole number ≥ 1. `as_needed`: true or false. `max_per_day`: positive number or null
- `medicine_name`: the pharmacist types or accepts it. Never auto-correct it.

**Approve flow (the rules the UI must keep)**
1. The Approve button is disabled while `can_approve` is false. List `problems` next to it.
2. Lines in `pending_acknowledgements` need an "I've read the reader notes" tick (`acknowledge`).
3. A language picker uses `languages` (currently `hi`, `ta`).
4. After approve, show the plan ID as a QR code for `https://<your-host>/p/<plan_id>`.
   After that the review is locked: `decide` returns 400.

**Evidence crop.** Boxes are 0–1000 relative to the image, y first:
`left = xmin/1000*W, top = ymin/1000*H, width = (xmax-xmin)/1000*W, height = (ymax-ymin)/1000*H`.
Pad about 2%. Draw it from `/image` on a canvas beside the field. `evidence` is null when Gemini
could not localise the field: show "no crop" and the `source_lines` text instead.

**Read-back sentence (M5).** Build one plain sentence per medicine from the **same approved values**
the icons use, for example "DELCON: 3 ml morning, afternoon and night, after food, 5 days".
Never from reader text.

## 4. Patient plan (zero-text page)

`GET /api/plans/<plan_id>`, real response, trimmed:

```json
{"plan_id": "PmbfkdvN", "language": "hi", "start": "2026-12-14T19:17:01+00:00",
 "medicines": [{
   "look": {"colour": "#0072B2", "shape": "square"},
   "form": "syrup", "dose_unit": "ml",
   "dosage": {"morning": 3.0, "afternoon": 3.0, "evening": 0.0, "night": 3.0},
   "as_needed": false, "max_per_day": null,
   "food_relation": "after_food", "duration_days": 5,
   "audio_key": "PmbfkdvN_1"}]}
```

There are no medicine names in it by design. The patient page must render **no letters and no
numerals** (plan M7; the text audit test will check the DOM):
- `look`: the medicine's colour + shape on the page and on the sticker (8 colour-blind-safe pairs).
- Times: sun / noon / evening / moon icons; one row per slot with a dose.
- Amount: dots for tablets (½ = half dot). For `ml`, use a spoon/cup icon repeated or filled. Decide one way and keep it.
- `food_relation`: plate-before / plate-after / plate-with icons; `any` = no icon.
- `as_needed`: a distinct "only when needed" icon and no time row. `max_per_day` = that many outlined dots.
- Days left: a row of `duration_days` dots from `start`, one emptied per day.
- `audio_key`: the voice clip for this medicine, once ElevenLabs is wired (not built yet).

## 5. Not built yet (backend side)
ElevenLabs voice and cached audio, Supabase storage (now JSON files in `data/runtime/`, git-ignored),
taken-dose logging and the caregiver alert, teach-back. The endpoints above will not change shape
when those are added.
