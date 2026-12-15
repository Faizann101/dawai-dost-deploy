# Precomputed Adaption outputs

Only files produced by running the **real fine-tuned model** offline go here, one per
demo prescription: `<prescription_id>.json`, a schema v1.0 `ReaderOutput` with
`"reader": "adaption"`. Add a `_meta` object with the model name, date and the command used:

```json
{"_meta": {"model": "...", "made": "2026-12-15", "how": "python ..."},
 "schema_version": "1.0", "prescription_id": "rx_demo_1", "reader": "adaption", "run_index": null,
 "medicines": [ ... ]}
```

Never hand-write or edit these files. Anything loaded from here is labelled
`source: "precomputed"` in the gate result, and must be labelled precomputed on the
architecture slide and in the pitch.
