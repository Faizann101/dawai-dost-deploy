# Steps 5 and 6: text readers, agreement gate, pharmacist approval

Tests: `tests/test_rules_parser.py`, `tests/test_agreement_gate.py`, `tests/test_review_and_adaption.py`.
Data and benchmark: `docs/ADAPTION_RUNBOOK.md`.

```
image ─┬─ Gemini run 1 ─┐
       ├─ Gemini run 2 ─┤
       ├─ Gemini run 3 ─┤
       └─ Transcription (Gemini, text only) ─┬─ Adaption (fine-tune) ─┤──> agreement gate ──> pharmacist review ──> approved plan
                                             └─ Rules Parser ─────────┘
```

| File | What it does |
|---|---|
| `backend/transcript/transcriber.py` | Separate Gemini call: copies medicine lines as text, interprets nothing |
| `backend/transcript/model.py` | `Transcript` shared by both text readers |
| `backend/rules_parser/parser.py` | Plain-code reader. Uses `shared_contract.py` for dosage, so it follows the same rules as Gemini |
| `backend/adaption/reader.py` | Fine-tune as reader: live endpoint → precomputed file → unavailable |
| `backend/gate/agreement.py` | Five votes per field; green only on full agreement with no flags |
| `backend/gate/review.py` | Pharmacist decisions; `approve()` refuses until nothing is pending |
| `backend/pipeline.py` | Runs it all (Gemini runs and transcription in parallel) |
| `run_gate_replay.py` | Gate on recorded runs + typed transcript. No API calls |
| `run_pipeline.py` | Live run on one image |

## Run

```bash
pip install -r requirements.txt pytest
python -m pytest -q                              # all tests
python run_gate_replay.py 6                      # strict gate, recorded data
python run_gate_replay.py 6 --json               # JSON for the frontend
python run_gate_replay.py 6 --without-adaption   # DEV ONLY, marked reduced_gate
python run_pipeline.py test_images/6.png         # live (needs GEMINI_API_KEY)
```

## Gate rules (thresholds live in `agreement.py`)

Three readers: **Gemini** (image), **Adaption** and the **Rules Parser** (both on the transcript).
Gemini's three runs are one reader: its value counts only when its successful runs agree, and
run-to-run differences are reported as "Gemini runs disagree", not as extra votes.

Each field of each medicine (matched by `line_index`) gets one status:

| Status | When |
|---|---|
| `agree` | All three readers present, equal values (name: trim + case-fold only), no reader flag, `shared_contract.check()` passes, and the value is a real answer |
| `flag` | Readers disagree, Gemini runs disagree, one reader null where others have a value, a reader flagged it, a shared-contract failure, a different medicine count, or an agreed "unknown" |
| `incomplete` | No disagreement among the readers that answered, but a reader or a Gemini run is unavailable (technical failure). Counted as neither agreement nor disagreement |

A line is **red** for any flag, any reader's `needs_pharmacist`, or a possible order difference
(same name at different line numbers). It is **incomplete** if the only issue is missing readings,
and **green** otherwise. Every `flag` and `incomplete` field needs a pharmacist decision. Green still
needs `approve()`.

`source_line` and evidence are shown, never compared (frozen schema rule 7; the handoff asked to
compare them, so this conflict needs settling with the team). Every reader's original value stays
in `votes`.

`required=` (`--without-adaption`) exists only to build the UI before Adaption is served, and the
result then says `reduced_gate: true`.

## Approval (`ReviewSession`)

- `decide(line, field, use_reader="gemini_run2")` or `decide(line, field, value=...)`
  for each flagged field. Values are type-checked, never reinterpreted.
- `acknowledge(line)` for each line where a reader asked for a pharmacist.
- `remove_line(line, reason)` for a struck-through medicine.
- `approve(pharmacist_id, language)` checks the plan is complete. Every slot needs a
  number unless the medicine is as-needed, and food and duration need values. It returns
  the approved structure plus an audit of every decision and the votes it replaced.
  Icons, voice, read-back sentence and sticker are built **only** from this.

## Evidence crop

Boxes are Gemini's `{ymin, xmin, ymax, xmax}` on a 0–1000 scale.
Pixel crop: `left = xmin/1000 × width`, `top = ymin/1000 × height`, and the same for max.
Pad by about 2%. Draw it with a canvas in the browser, so no image library is needed.

## Adaption training format (decide before making the dataset)

`reader.py` sends **one transcript line** as the user message, with `LINE_PROMPT` as the
system message, and expects one JSON object with exactly these keys:

```json
{"medicine_name": "Amoxil 500", "form": "capsule",
 "dosage": {"morning": 1, "afternoon": 0, "evening": 0, "night": 1},
 "dose_unit": "capsule", "food_relation": "after_food", "duration_days": 5,
 "as_needed": false, "max_per_day": null, "needs_pharmacist": false,
 "reason_codes": [], "reason_text": null, "flagged_fields": []}
```

The frozen schema judges each answer. A line that fails becomes an abstention (all
null, flagged), never a guess. Train on this exact format. If Spike 1 shows the
endpoint is not OpenAI-compatible, only `_post_chat` changes.

Fallback order (plan §4.2): endpoint → hosted export (same API) → precomputed JSON in
`backend/adaption/precomputed/`, produced by the real model and labelled precomputed
everywhere.

## Found while building (to settle with the team)

1. **"T." prefix.** Gemini keeps it in the name ("T. Acyclovir 400", image 4) but strips
   "Tab". The parser treats both as form. The gate therefore flags these names. Either
   add "T." to the prefix rule in `GEMINI_PROMPT` or remove `t` from `_PREFIX` in the
   parser. Pick one rule for every reader.
2. **Gemini's `source_line` is not consistent across runs.** Image 1 has "flagyl 400"
   vs "flagyl 400 1-0-1 BBF BD". This is why the text readers use a separate transcript.
3. **Transcription is still Gemini on the image.** An OCR misreading reaches Adaption
   and the parser alike, so their agreement checks the interpretation, not the text.
   The three image-reading Gemini runs remain the check on the text itself.
4. **Real patient data.** `test_images/1.png` and `6.png` show real names (6 is a child,
   with age and weight). Plan rule: synthetic or self-written only. Keep them out of the
   public repo, the slides and the demo, or blur the header.
5. **Not built here:** the stronger-model retry for flagged fields (plan §4.1), the
   duplicate-dose check (A5), a web API around `ReviewSession`, and the read-back sentence.
