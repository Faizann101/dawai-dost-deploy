# Dawai Dost: test report (14 December 2026)

## Summary
| Check | Result |
|---|---|
| Offline tests (mocked model responses) | 225 passed, 0 failed (72 in the earlier test files; 153 in `test_shared_contract.py`) |
| Live Gemini runs with the new code | **NOT COMPLETED** |
| Frozen schema v1.0 | Not modified |
| Adaption, Rules Parser, agreement gate | **Not tested: they do not exist yet** |

## Live API results (new code)
No successful live run. The build sandbox has no real API key and cannot resolve
generativelanguage.googleapis.com. Attempt made with a dummy key:

```
run 1: technical_failure (4 attempts)
run 2: technical_failure (4 attempts)
run 3: technical_failure (4 attempts)
```

To run all three yourself from the project root: `python run_live_check.py test_images/3.png`.
Results are saved to `live_outputs/after_change/`.

## Recorded live outputs (OLD code)
`live_outputs/before_change/run1-3.json` are the three real outputs from your console logs,
typed out into files. They are **not** results of this update. Replayed against the new rules:

| Run | Schedules with null instead of 0 | Days supply used as duration | SOS evidence on non-SOS medicines | Names |
|---|---|---|---|---|
| 1 | 3 of 3 | 3 of 3 | 0 | printed "tablet" dropped |
| 2 | 3 of 3 | 3 of 3 | 0 | printed "tablet" dropped |
| 3 | 0 | 3 of 3 | 3 | match the image |

## Files
Modified: `backend/gemini/extractor.py`

New: `backend/shared_contract.py`, `tests/test_shared_contract.py`, `run_live_check.py`,
`TEST_REPORT.md`, `docs/SHARED_EXTRACTION_CONTRACT.md`, `live_outputs/before_change/run1.json`, `run2.json`, `run3.json`

Also modified: `tests/test_gemini_extractor.py`

Included unchanged: `backend/gemini/config.py`,
`tests/test_extractor_review_checks.py`, `tests/test_extractor_bd.py`, `test_images/3.png` (your image)

## Fixes
1. **0 versus null.** The prompt said "not stated = null", which left unnamed times open to
   either value. It now says a complete instruction makes unnamed times 0. A code check
   rejects a wrong split for plain sentences and BD/OD/TDS/HS, then does a fresh read
   (a correction round is not allowed to turn null into 0, and that rule is unchanged).
2. **Days supply.** A duration is rejected unless the medicine's own directions contain
   duration wording. Flagging it is not enough. A correction cannot add the wording.
3. **Names.** A word printed in the title, such as "tablet", now stays in the name.
4. **SOS evidence.** An `as_needed` box on a non-SOS medicine is rejected.
5. **Maximum per day.** Rejected without written maximum wording.

No output value is edited by code. Existing checks were not removed.

## Contract clarification applied
- Resolved: `1-0-1` = morning 1, night 1 (frozen schema). `1-0-1-0` = morning 1, evening 1.
- Unreadable positions (`?`): known slots kept, unknown null, `dosage` flagged, even if a draft was already flagged.
- Written quantities preserved; unclear quantities and "as directed" are not assumed.
- Adaption and Rules Parser read a shared transcript, not Gemini JSON. See `docs/SHARED_EXTRACTION_CONTRACT.md`.
- No live API tests were run for this change.

## Confirmed dosage rules (latest change)
- Every readable pattern slot must be kept and every `?` slot null, whatever review flags are set.
- `1-0-?` = 1, 0, 0, null: in a 3-part pattern the third position is night and evening is 0.
- A correction round can only withdraw a value named in the rejection.
- Updated with approval: `test_missing_dosage_slot_requires_flag`.
- No live API tests were run.

## Quantity beside a pattern (latest change)
- Every readable non-zero slot must equal the written quantity, even when already flagged.
- A pattern and quantity that disagree give null plus a `dosage` flag.
- No live API tests were run.

## Not verifiable yet
- That Adaption and Rules Parser follow these rules or read the image independently.
  `backend/shared_contract.py` is reader-agnostic so they can use it.
- Agreement gate comparison, disagreement reporting and pharmacist routing.
- That no schedule reaches a patient without pharmacist approval.

## Limitations
- The new prompt has never been run against Gemini. Consistency across runs is unproven.
- The schedule check covers only simple wording. Other wording relies on the prompt.
- One case in `test_extractor_review_checks.py` accepts nulls for `x` at the older check level.
  The full pipeline now rejects that draft. The test was left unchanged.
- Quantities are recognised only beside a unit (tablet, capsule, ml, drops, puffs, sachet, tsp), with
  number words up to six. Values above 20 are treated as strengths. Other wordings rely on the prompt.
- If every retry fails, `output` is empty. Drafts remain in `rejected_drafts`.
- Partly unknown plain sentences (not dash patterns) rely on the prompt.
- Checks trust Gemini's `source_line`. A consistent misreading can pass.
- Bounding-box accuracy is not checked, apart from the SOS and shared-box rules.
- Expect possibly more `manual_review` results.
- Tests ran with a dummy key on the sandbox's package versions, not your pytest 7.4.4.
- An `ok` result is not clinical approval.

## Full pytest output
```
============================= test session starts ==============================
platform linux -- Python 3.12.3, pytest-9.2.0, pluggy-1.7.0 -- /usr/bin/python
rootdir: /home/claude/z
plugins: platformdirs-4.13.0, anyio-4.16.0
collecting ... collected 225 items

tests/test_extractor_bd.py::test_prompt_defines_bd_as_twice_daily PASSED [  0%]
tests/test_extractor_bd.py::test_bd_is_not_a_food_cue PASSED             [  0%]
tests/test_extractor_bd.py::test_food_value_from_bd_alone_is_rejected PASSED [  1%]
tests/test_extractor_bd.py::test_bd_row_with_null_food_keeps_schedule_and_review_flag PASSED [  1%]
tests/test_extractor_review_checks.py::test_accepted[kwargs0] PASSED     [  2%]
tests/test_extractor_review_checks.py::test_accepted[kwargs1] PASSED     [  2%]
tests/test_extractor_review_checks.py::test_accepted[kwargs2] PASSED     [  3%]
tests/test_extractor_review_checks.py::test_accepted[kwargs3] PASSED     [  3%]
tests/test_extractor_review_checks.py::test_accepted[kwargs4] PASSED     [  4%]
tests/test_extractor_review_checks.py::test_accepted[kwargs5] PASSED     [  4%]
tests/test_extractor_review_checks.py::test_accepted[kwargs6] PASSED     [  4%]
tests/test_extractor_review_checks.py::test_accepted[kwargs7] PASSED     [  5%]
tests/test_extractor_review_checks.py::test_accepted[kwargs8] PASSED     [  5%]
tests/test_extractor_review_checks.py::test_accepted[kwargs9] PASSED     [  6%]
tests/test_extractor_review_checks.py::test_rejected[kwargs0] PASSED     [  6%]
tests/test_extractor_review_checks.py::test_rejected[kwargs1] PASSED     [  7%]
tests/test_extractor_review_checks.py::test_rejected[kwargs2] PASSED     [  7%]
tests/test_extractor_review_checks.py::test_rejected[kwargs3] PASSED     [  8%]
tests/test_extractor_review_checks.py::test_rejected[kwargs4] PASSED     [  8%]
tests/test_extractor_review_checks.py::test_rejected[kwargs5] PASSED     [  8%]
tests/test_extractor_review_checks.py::test_rejected[kwargs6] PASSED     [  9%]
tests/test_extractor_review_checks.py::test_rejected[kwargs7] PASSED     [  9%]
tests/test_extractor_review_checks.py::test_rejected[kwargs8] PASSED     [ 10%]
tests/test_extractor_review_checks.py::test_shared_box[dosage] PASSED    [ 10%]
tests/test_extractor_review_checks.py::test_shared_box[medicine_name] PASSED [ 11%]
tests/test_extractor_review_checks.py::test_shared_box[food_relation] PASSED [ 11%]
tests/test_extractor_review_checks.py::test_correction_cannot_rewrite_dose_wording[x - x - 1-1 - x - 1] PASSED [ 12%]
tests/test_extractor_review_checks.py::test_correction_cannot_rewrite_dose_wording[3 mL TDS-TDS] PASSED [ 12%]
tests/test_extractor_review_checks.py::test_correction_cannot_rewrite_dose_wording[4 mL Q6H-4 mL] PASSED [ 12%]
tests/test_extractor_review_checks.py::test_correction_cannot_rewrite_dose_wording[Drotin M BD-Drotin M] PASSED [ 13%]
tests/test_gemini_extractor.py::test_typed_prescription_ok PASSED        [ 13%]
tests/test_gemini_extractor.py::test_handwritten_all_food_flagged_ok PASSED [ 14%]
tests/test_gemini_extractor.py::test_prn_valid_ok PASSED                 [ 14%]
tests/test_gemini_extractor.py::test_null_food_unflagged_then_model_adds_flags_ok PASSED [ 15%]
tests/test_gemini_extractor.py::test_model_invents_food_to_dodge_flag_is_rejected PASSED [ 15%]
tests/test_gemini_extractor.py::test_model_changes_a_read_value_during_correction_is_rejected PASSED [ 16%]
tests/test_gemini_extractor.py::test_still_invalid_after_retries_goes_to_manual_review PASSED [ 16%]
tests/test_gemini_extractor.py::test_prn_with_dosage_then_corrected_by_nulling_slots PASSED [ 16%]
tests/test_gemini_extractor.py::test_prn_with_dosage_corrected_by_flipping_as_needed_is_rejected PASSED [ 17%]
tests/test_gemini_extractor.py::test_prn_never_repaired_silently PASSED  [ 17%]
tests/test_gemini_extractor.py::test_wrong_run_index_is_not_overwritten PASSED [ 18%]
tests/test_gemini_extractor.py::test_wrong_run_index_then_corrected PASSED [ 18%]
tests/test_gemini_extractor.py::test_wrong_prescription_id_rejected PASSED [ 19%]
tests/test_gemini_extractor.py::test_request_schema_pins_metadata_and_frozen_schema_untouched PASSED [ 19%]
tests/test_gemini_extractor.py::test_request_config_has_no_temperature_and_uses_json_schema PASSED [ 20%]
tests/test_gemini_extractor.py::test_transient_then_success[503-UNAVAILABLE] PASSED [ 20%]
tests/test_gemini_extractor.py::test_transient_then_success[504-DEADLINE_EXCEEDED] PASSED [ 20%]
tests/test_gemini_extractor.py::test_transient_then_success[500-INTERNAL] PASSED [ 21%]
tests/test_gemini_extractor.py::test_transient_then_success[429-RESOURCE_EXHAUSTED] PASSED [ 21%]
tests/test_gemini_extractor.py::test_persistent_503_is_technical_failure_not_manual_review PASSED [ 22%]
tests/test_gemini_extractor.py::test_persistent_504_is_technical_failure PASSED [ 22%]
tests/test_gemini_extractor.py::test_permanent_errors_not_retried[400-INVALID_ARGUMENT] PASSED [ 23%]
tests/test_gemini_extractor.py::test_permanent_errors_not_retried[401-UNAUTHENTICATED] PASSED [ 23%]
tests/test_gemini_extractor.py::test_permanent_errors_not_retried[403-PERMISSION_DENIED] PASSED [ 24%]
tests/test_gemini_extractor.py::test_permanent_errors_not_retried[404-NOT_FOUND] PASSED [ 24%]
tests/test_gemini_extractor.py::test_builtin_network_errors_retried PASSED [ 24%]
tests/test_gemini_extractor.py::test_httpx_style_exception_recognised PASSED [ 25%]
tests/test_gemini_extractor.py::test_programming_error_is_not_swallowed PASSED [ 25%]
tests/test_gemini_extractor.py::test_fallback_model_used_only_after_primary_exhausted PASSED [ 26%]
tests/test_gemini_extractor.py::test_malformed_json_fresh_retry_then_ok PASSED [ 26%]
tests/test_gemini_extractor.py::test_persistent_malformed_json_manual_review PASSED [ 27%]
tests/test_gemini_extractor.py::test_empty_and_none_text_retried PASSED  [ 27%]
tests/test_gemini_extractor.py::test_no_candidates_is_empty_response PASSED [ 28%]
tests/test_gemini_extractor.py::test_truncated_output_not_parsed_as_valid PASSED [ 28%]
tests/test_gemini_extractor.py::test_safety_block_goes_to_manual_review_without_retry PASSED [ 28%]
tests/test_gemini_extractor.py::test_prompt_feedback_block PASSED        [ 29%]
tests/test_gemini_extractor.py::test_empty_medicines_rejected PASSED     [ 29%]
tests/test_gemini_extractor.py::test_nothing_readable_placeholder_entry_is_valid PASSED [ 30%]
tests/test_gemini_extractor.py::test_missing_duration_without_flag_corrected PASSED [ 30%]
tests/test_gemini_extractor.py::test_missing_dosage_slot_requires_flag PASSED [ 31%]
tests/test_gemini_extractor.py::test_bad_inputs_raise PASSED             [ 31%]
tests/test_gemini_extractor.py::test_client_closed_only_when_owned PASSED [ 32%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Take 1 tablet in the morning.-expected0] PASSED [ 32%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Take 1 tablet in the morning and 1 tablet in the evening.-expected1] PASSED [ 32%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Tab X 500 BD x 5 days-expected2] PASSED [ 33%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Tab X OD-expected3] PASSED [ 33%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Tab X TDS-expected4] PASSED [ 34%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Tab X HS-expected5] PASSED [ 34%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[1/2 tab BD-expected6] PASSED [ 35%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Take half a tablet at bedtime-expected7] PASSED [ 35%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Take quarter tablet in the morning-expected8] PASSED [ 36%]
tests/test_shared_contract.py::test_complete_instruction_fixes_all_slots[Syp X 3 ml TDS-expected9] PASSED [ 36%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[None] PASSED [ 36%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[Take 1 tablet twice a day] PASSED [ 37%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[Take 1 tablet SOS] PASSED [ 37%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[BD then OD] PASSED [ 38%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[1-0-? BD] PASSED [ 38%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[Syp X TDS] PASSED [ 39%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[Take 1 or 2 tablets at night] PASSED [ 39%]
tests/test_shared_contract.py::test_unclear_instruction_is_not_judged[Take 1 tablet in the morning, and more if needed] PASSED [ 40%]
tests/test_shared_contract.py::test_null_for_an_unnamed_time_is_rejected[d0] PASSED [ 40%]
tests/test_shared_contract.py::test_null_for_an_unnamed_time_is_rejected[d1] PASSED [ 40%]
tests/test_shared_contract.py::test_unknown_dosage_stays_null PASSED     [ 41%]
tests/test_shared_contract.py::test_three_part_pattern_follows_frozen_schema PASSED [ 41%]
tests/test_shared_contract.py::test_sos_is_all_null_and_zero_is_refused_by_schema PASSED [ 42%]
tests/test_shared_contract.py::test_days_supply_and_advice_are_not_durations[Take 1 tablet in the morning.] PASSED [ 42%]
tests/test_shared_contract.py::test_days_supply_and_advice_are_not_durations[Take 1 tablet in the morning. Days supply: 90] PASSED [ 43%]
tests/test_shared_contract.py::test_days_supply_and_advice_are_not_durations[Take 1 tablet in the morning. 90 day supply] PASSED [ 43%]
tests/test_shared_contract.py::test_days_supply_and_advice_are_not_durations[Take 1 tablet in the morning. Rest for 4 days] PASSED [ 44%]
tests/test_shared_contract.py::test_explicit_durations_accepted[x 5 days-5] PASSED [ 44%]
tests/test_shared_contract.py::test_explicit_durations_accepted[x5d-5] PASSED [ 44%]
tests/test_shared_contract.py::test_explicit_durations_accepted[for 1 week-7] PASSED [ 45%]
tests/test_shared_contract.py::test_explicit_durations_accepted[for 2 weeks-14] PASSED [ 45%]
tests/test_shared_contract.py::test_explicit_durations_accepted[for 1 month-30] PASSED [ 46%]
tests/test_shared_contract.py::test_invented_maximum_rejected_written_one_accepted PASSED [ 46%]
tests/test_shared_contract.py::test_fabricated_as_needed_evidence_rejected PASSED [ 47%]
tests/test_shared_contract.py::test_name_passes_through_untouched PASSED [ 47%]
tests/test_shared_contract.py::test_wrong_zero_null_split_gets_a_fresh_read PASSED [ 48%]
tests/test_shared_contract.py::test_persistent_wrong_split_goes_to_manual_review PASSED [ 48%]
tests/test_shared_contract.py::test_correction_nulls_days_supply PASSED  [ 48%]
tests/test_shared_contract.py::test_correction_cannot_add_duration_wording PASSED [ 49%]
tests/test_shared_contract.py::test_recorded_live_outputs_are_no_longer_accepted[1] PASSED [ 49%]
tests/test_shared_contract.py::test_recorded_live_outputs_are_no_longer_accepted[2] PASSED [ 50%]
tests/test_shared_contract.py::test_recorded_live_outputs_are_no_longer_accepted[3] PASSED [ 50%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[1-1-1-expected0] PASSED [ 51%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[1-1-1-0-expected1] PASSED [ 51%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[0-0-1-expected2] PASSED [ 52%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[0-0-1-0-expected3] PASSED [ 52%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[1-0-1.-expected4] PASSED [ 52%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[1-?-1-expected5] PASSED [ 53%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[?-0-1-expected6] PASSED [ 53%]
tests/test_shared_contract.py::test_three_and_four_part_patterns[1-0-??-1-expected7] PASSED [ 54%]
tests/test_shared_contract.py::test_known_slots_kept_and_unknown_null[1-?-1-d0] PASSED [ 54%]
tests/test_shared_contract.py::test_known_slots_kept_and_unknown_null[1-0-?-1-d1] PASSED [ 55%]
tests/test_shared_contract.py::test_known_slots_kept_and_unknown_null[2 tablets 1-?-1-d2] PASSED [ 55%]
tests/test_shared_contract.py::test_known_slots_kept_and_unknown_null[3 ml 1-?-1-d3] PASSED [ 56%]
tests/test_shared_contract.py::test_partial_pattern_errors_even_when_flagged[d0] PASSED [ 56%]
tests/test_shared_contract.py::test_partial_pattern_errors_even_when_flagged[d1] PASSED [ 56%]
tests/test_shared_contract.py::test_partial_pattern_errors_even_when_flagged[d2] PASSED [ 57%]
tests/test_shared_contract.py::test_partial_pattern_must_flag_dosage PASSED [ 57%]
tests/test_shared_contract.py::test_unknown_turned_into_zero_is_reread PASSED [ 58%]
tests/test_shared_contract.py::test_written_quantity_preserved[2 tablets BD-expected0] PASSED [ 58%]
tests/test_shared_contract.py::test_written_quantity_preserved[four tablets OD-expected1] PASSED [ 59%]
tests/test_shared_contract.py::test_written_quantity_preserved[1 1/2 tablets BD-expected2] PASSED [ 59%]
tests/test_shared_contract.py::test_written_quantity_preserved[1\xbd tab HS-expected3] PASSED [ 60%]
tests/test_shared_contract.py::test_written_quantity_preserved[Tab X 500 mg TDS x 5 days-expected4] PASSED [ 60%]
tests/test_shared_contract.py::test_uncertain_quantity_or_incomplete_schedule_not_assumed[Tab X 2 BD] PASSED [ 60%]
tests/test_shared_contract.py::test_uncertain_quantity_or_incomplete_schedule_not_assumed[2 sachets BD] PASSED [ 61%]
tests/test_shared_contract.py::test_uncertain_quantity_or_incomplete_schedule_not_assumed[BD as directed] PASSED [ 61%]
tests/test_shared_contract.py::test_uncertain_quantity_or_incomplete_schedule_not_assumed[five tablets BD] PASSED [ 62%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-expected0-nothing] PASSED [ 62%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-expected0-name] PASSED [ 63%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-expected0-food] PASSED [ 63%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-expected0-duration] PASSED [ 64%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-expected0-dosage] PASSED [ 64%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-0-expected1-nothing] PASSED [ 64%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-0-expected1-name] PASSED [ 65%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-0-expected1-food] PASSED [ 65%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-0-expected1-duration] PASSED [ 66%]
tests/test_shared_contract.py::test_known_dosage_survives_any_review_flag[1-0-1-0-expected1-dosage] PASSED [ 66%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d0-nothing] PASSED [ 67%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d0-name] PASSED [ 67%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d0-food] PASSED [ 68%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d0-duration] PASSED [ 68%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d0-dosage] PASSED [ 68%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d1-nothing] PASSED [ 69%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d1-name] PASSED [ 69%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d1-food] PASSED [ 70%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d1-duration] PASSED [ 70%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d1-dosage] PASSED [ 71%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d2-nothing] PASSED [ 71%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d2-name] PASSED [ 72%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d2-food] PASSED [ 72%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d2-duration] PASSED [ 72%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d2-dosage] PASSED [ 73%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d3-nothing] PASSED [ 73%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d3-name] PASSED [ 74%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d3-food] PASSED [ 74%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d3-duration] PASSED [ 75%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d3-dosage] PASSED [ 75%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d4-nothing] PASSED [ 76%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d4-name] PASSED [ 76%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d4-food] PASSED [ 76%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d4-duration] PASSED [ 77%]
tests/test_shared_contract.py::test_complete_pattern_may_not_be_nulled[d4-dosage] PASSED [ 77%]
tests/test_shared_contract.py::test_partial_pattern_full_pipeline PASSED [ 78%]
tests/test_shared_contract.py::test_sos_full_pipeline PASSED             [ 78%]
tests/test_shared_contract.py::test_correction_may_not_erase_unrelated_values[change0] PASSED [ 79%]
tests/test_shared_contract.py::test_correction_may_not_erase_unrelated_values[change1] PASSED [ 79%]
tests/test_shared_contract.py::test_correction_may_not_erase_unrelated_values[change2] PASSED [ 80%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[2 tablets 1-0-1-expected0] PASSED [ 80%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[two tablets 1-0-1-0-expected1] PASSED [ 80%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[1 1/2 tablets 1-1-1-expected2] PASSED [ 81%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[2 drops 1-0-1-expected3] PASSED [ 81%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[2 tablets 1-0-?-expected4] PASSED [ 82%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[2 tablets ?-0-1-expected5] PASSED [ 82%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[5 ml 1-0-1-expected6] PASSED [ 83%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[2.5 ml 1-1-1-expected7] PASSED [ 83%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[250mg/5 ml 3 ml 1-0-1-expected8] PASSED [ 84%]
tests/test_shared_contract.py::test_written_quantity_beside_pattern_accepted[3 ml 1-?-1-expected9] PASSED [ 84%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-1-wrong0] PASSED [ 84%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-1-wrong1] PASSED [ 85%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-1-wrong2] PASSED [ 85%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[two tablets 1-0-1-0-wrong3] PASSED [ 86%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[two tablets 1-0-1-0-wrong4] PASSED [ 86%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[two tablets 1-0-1-0-wrong5] PASSED [ 87%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[1 1/2 tablets 1-1-1-wrong6] PASSED [ 87%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[1 1/2 tablets 1-1-1-wrong7] PASSED [ 88%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[1 1/2 tablets 1-1-1-wrong8] PASSED [ 88%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 drops 1-0-1-wrong9] PASSED [ 88%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 drops 1-0-1-wrong10] PASSED [ 89%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 drops 1-0-1-wrong11] PASSED [ 89%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-?-wrong12] PASSED [ 90%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-?-wrong13] PASSED [ 90%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-?-wrong14] PASSED [ 91%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets 1-0-?-wrong15] PASSED [ 91%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets ?-0-1-wrong16] PASSED [ 92%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets ?-0-1-wrong17] PASSED [ 92%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets ?-0-1-wrong18] PASSED [ 92%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2 tablets ?-0-1-wrong19] PASSED [ 93%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[5 ml 1-0-1-wrong20] PASSED [ 93%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[5 ml 1-0-1-wrong21] PASSED [ 94%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[5 ml 1-0-1-wrong22] PASSED [ 94%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2.5 ml 1-1-1-wrong23] PASSED [ 95%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2.5 ml 1-1-1-wrong24] PASSED [ 95%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[2.5 ml 1-1-1-wrong25] PASSED [ 96%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[250mg/5 ml 3 ml 1-0-1-wrong26] PASSED [ 96%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[250mg/5 ml 3 ml 1-0-1-wrong27] PASSED [ 96%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[250mg/5 ml 3 ml 1-0-1-wrong28] PASSED [ 97%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[3 ml 1-?-1-wrong29] PASSED [ 97%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[3 ml 1-?-1-wrong30] PASSED [ 98%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[3 ml 1-?-1-wrong31] PASSED [ 98%]
tests/test_shared_contract.py::test_wrong_quantity_beside_pattern_rejected[3 ml 1-?-1-wrong32] PASSED [ 99%]
tests/test_shared_contract.py::test_contradictory_quantity_is_not_guessed PASSED [ 99%]
tests/test_shared_contract.py::test_correction_may_not_drop_the_written_quantity PASSED [100%]

============================= 225 passed in 1.41s ==============================
```


---

# Update: Adaption, Rules Parser and agreement gate (14 December 2026, night)

## Summary
| Check | Result |
|---|---|
| New offline tests | 86 passed (`test_rules_parser.py`, `test_agreement_gate.py`, `test_review_and_adaption.py`) |
| Existing tests | Not modified. Run together on the team laptop: 225 + 73 = 298 passed (before tonight's gate changes; rerun) |
| Frozen schema v1.0, Gemini extractor, config, shared contract | Not modified |
| Live pipeline (image 6) | 3 Gemini runs + new transcription + rules parser ran; transcript matched the page |
| Adaption reader | Code and tests done; no fine-tuned model served yet |

## Built
- `backend/transcript/`: separate Gemini text-only transcription; Adaption and the Rules Parser never see Gemini JSON.
- `backend/rules_parser/parser.py`: deterministic reader; dosage via `shared_contract.py`; passes `shared_contract.check()` on all 1,340 dataset lines.
- `backend/adaption/reader.py`: live endpoint, then precomputed file (labelled), else unavailable. Bad answers become abstentions.
- `backend/gate/agreement.py`: three readers, Gemini runs as one reader, statuses `agree` / `flag` / `incomplete`.
- `backend/gate/review.py`: pharmacist decisions with audit; approval blocked while anything is pending.
- `tools/make_dataset.py`, `tools/benchmark.py`, `tools/save_precomputed.py`, `data/adaption/`.

## Handoff section 12 cases covered
Three agree; one disagrees; one null; one technical failure (incomplete, not a disagreement); different
medicine counts; order differences; dosage, food and duration disagreements; flags kept despite
agreement; evidence kept; shared-contract failure; correction and approval; no approval while unresolved;
Gemini run inconsistency (recorded image 1: Drotin M afternoon 0 in runs 1 and 3, 1 in run 2).

## Differences from the handoff
- New readers return `ReaderResult` (Gemini's `ExtractionResult` is wrapped, unchanged), not `ExtractionResult` itself.
- `source_line` and evidence are not compared, following frozen schema rule 7.
- Readers are matched by `line_index` (rule 6). Order differences are flagged, not re-aligned.

## Not verified
- No fine-tuned Adaption model yet, so no three-reader live run.
- Rules parser benchmark is optimistic: it was tuned while looking at errors on the whole dataset.
- Test images 1 and 6 contain real patient details: keep them out of the public repo and the demo.
