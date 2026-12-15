# Adaption "Expand" result: checked and excluded

Adaptive Data -> Expand -> Same task, +1,000 rows (10 credits), on 358 truth-first examples, 14 Dec 2026.
Every new row was checked against the frozen schema v1.0 before training.

- Schema-valid new rows: **0 / 1000**
- form not an allowed value ("Tablet"): 996
- strength removed from the medicine name ("Glimepiride 2mg" -> "Glimepiride"): 974
- max_per_day filled in with no written maximum: 958
- dose_unit not allowed ("mg"): 844
- food_relation not allowed ("After food"): 705
- a dose slot of 10 or more: milligrams written as a tablet count ("Sertraline 50mg OD" -> 50 in the morning): 626
- TDS without a night dose: 125

Decision: none of the generated answers are used. Training uses only examples whose answer was fixed
before the line was written (tools/make_dataset.py), now 1,200 generated + 38 hand-written flag cases (x3).
What the expansion did teach us: real lines often carry strengths such as "50mg"; generic names with
written strengths were added to the generator so the model learns that "mg" is never a dose count.
