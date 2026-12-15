# Adaption runbook: data → fine-tune → endpoint → benchmark → demo

Work top to bottom. Screenshot every screen with a number on it: those screenshots are the proof for the Adaption slide.

## 0. The data (done)

`python tools/make_dataset.py` rebuilds everything in `data/adaption/`.

| File | What | Goes to Adaption? |
|---|---|---|
| `train.jsonl` | 358 examples, chat format (system / user / assistant) | **Yes** |
| `train.csv` | Same, as `prompt`, `completion` | Only if JSONL is refused |
| `test.jsonl`, `test_lines.json` | 102 held-out lines, different medicine names and some unseen phrasings | **Never** |

The answer is fixed first and the line is written from it, so labels are not guessed.
About 11% are hand-written tricky lines whose right answer is "flag it". Mix: en 169, hi 98, ta 87, mixed 4.

## 1. Adaptive Data

1. New dataset → upload `train.jsonl`.
2. Run analysis, then adaptation/expansion. Keep the task identical: one line in, the same JSON out.
3. Before export, open 10 adapted examples and check that the JSON is still valid with the same keys.
   Drop any example where the medicine name was changed or corrected.
4. Screenshot the quality score exactly as shown. Never round it up or restate it.

## 2. Fine-tune (Together, from inside Adaption)

- Connect the Together account if asked. Check who pays for the run: Adaption credits or Together billing.
- Base model: the smallest instruct model offered (a few billion parameters is plenty). LoRA, short run.
- Check the cost and time estimate before you press start. Screenshot it, and the win-rate view if shown.
- Write down the base model name: the benchmark needs it.

## 3. Endpoint (costs money every minute)

Fine-tunes are served on a **dedicated endpoint**, billed per minute even when idle.

1. Together dashboard → Models → your fine-tune → Create dedicated endpoint (smallest hardware, 1 replica).
2. When it shows READY, put these in `.env`:
   ```
   ADAPTION_API_BASE=https://api-inference.together.ai/v1
   ADAPTION_API_KEY=<your Together API key>
   ADAPTION_MODEL=<the endpoint/model string Together shows for calls>
   ```
   If the dashboard shows a different base URL for this endpoint, use that one.
3. Quick check: `python run_pipeline.py test_images/6.png`. Adaption should now say `ok  live`.
4. **Stop the endpoint whenever you are not using it.**

## 4. Benchmark (endpoint must be running)

```
python tools/benchmark.py
```

It runs every configured system and caches answers in `data/benchmark/outputs/`, so a rerun
only calls what is missing. Results go to `data/benchmark/results.md`. The base-model row is optional:
```
BENCH_BASE_API=...   BENCH_BASE_KEY=...   BENCH_BASE_MODEL=<the base model you fine-tuned>
```
Leave it out if the base model has no serverless endpoint, and say so on the slide.

Put the real table on the slide as it comes out. If the fine-tune does not beat Gemini few-shot, the
claim becomes: comparable accuracy from a small, cheap model, trained to abstain, used as an
independent second reader.

Honest notes for the slide:
- The rules parser was tuned tonight while looking at errors on the whole dataset, test lines included,
  so its row is optimistic. The fine-tune and Gemini never saw the test set.
- The test set is synthetic and written by the same generator, with held-out names and phrasings.
  The plan's 20 lines from a teammate who has not seen the generator are still missing: add them to
  `data/adaption/test_lines.json` (same format) if anyone has 15 minutes.

## 5. Demo prescriptions, precomputed backup

While the endpoint runs, save the fine-tune's answers for each demo prescription, so the demo still
works if the endpoint is stopped or slow:

```
python tools/save_precomputed.py test_images/<demo>.png
```

This writes `backend/adaption/precomputed/rx_<demo>.json`. With `ADAPTION_MODE=auto`, the app uses the
live endpoint when it answers, otherwise this file, and labels it `precomputed` in the gate result.
Say "precomputed" on the architecture slide if that is what the judges see.

## 6. Stop the endpoint

Together dashboard → Endpoints → Stop (or delete). Check that no endpoint is still running.
