"""
Six-system benchmark on the held-out test set (data/adaption/test_lines.json). Plan section 4.2.

    python tools/benchmark.py                      # runs every system that is configured
    python tools/benchmark.py --only rules_parser  # one system
    python tools/benchmark.py --report             # rebuild the tables from saved outputs

Systems (each skipped, with the reason, if not configured):
  rules_parser      plain code, no model                          always available
  base_model        the untuned base model, same prompt           BENCH_BASE_API, BENCH_BASE_KEY, BENCH_BASE_MODEL
  gemini_zero_shot  Gemini, text only, same prompt                GEMINI_API_KEY
  gemini_few_shot   Gemini + 8 training examples                  GEMINI_API_KEY
  fine_tuned        the Adaption fine-tune                        ADAPTION_API_BASE, ADAPTION_API_KEY, ADAPTION_MODEL
  fine_tuned_gate   fine-tune + Gemini few-shot + rules parser; a field is auto-accepted only if all three agree
                    and none flags it, otherwise it goes to the pharmacist (the deployed design)

Each system's answers are saved to data/benchmark/outputs/<system>.jsonl, so a rerun only calls
what is missing. Results: data/benchmark/results.json and results.md. Report numbers as x/n.

Silent-wrong: a field the system answered, did not flag, and got wrong. This is the safety metric.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

from backend.adaption.reader import LINE_PROMPT, _line_from_model, _post_chat, _strip_fences, abstain_line  # noqa: E402
from backend.rules_parser.parser import parse_line  # noqa: E402

TEST = ROOT / "data" / "adaption" / "test_lines.json"
TRAIN = ROOT / "data" / "adaption" / "train.jsonl"
OUT = ROOT / "data" / "benchmark"
FIELDS = ("medicine_name", "form", "dosage.morning", "dosage.afternoon", "dosage.evening", "dosage.night",
          "dose_unit", "food_relation", "duration_days", "as_needed", "max_per_day")
SYSTEMS = ("rules_parser", "base_model", "gemini_zero_shot", "gemini_few_shot", "fine_tuned", "fine_tuned_gate")


# ------------------------------------------------------------------ helpers
def get(m: dict, f: str):
    if f.startswith("dosage."):
        return (m.get("dosage") or {}).get(f.split(".", 1)[1])
    return m.get(f)


def same(f, a, b) -> bool:
    if f == "medicine_name" and isinstance(a, str) and isinstance(b, str):
        return a.strip().casefold() == b.strip().casefold()
    if a is None or b is None:
        return a is None and b is None
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(float(a), float(b), abs_tol=1e-9)
    return a == b


def flagged(m: dict, f: str) -> bool:
    key = "dosage" if f.startswith("dosage.") else f
    return key in (m.get("flagged_fields") or [])


def to_medicine(text: str, raw: str) -> tuple[dict, bool]:
    """Model text -> (schema-valid medicine dict, valid?). Invalid answers become abstentions."""
    try:
        return _line_from_model(1, text, json.loads(_strip_fences(raw))), True
    except Exception:  # noqa: BLE001
        return abstain_line(1, text, "invalid output"), False


# ------------------------------------------------------------------ callers
def openai_caller(base, key, model):
    timeout = float(os.getenv("ADAPTION_TIMEOUT_SECONDS", "60"))
    return lambda text: _post_chat(base, key, model, text, timeout)


def line_schema() -> dict:
    """The frozen Medicine schema minus the keys we fill in ourselves: the same contract the real Gemini reader gets."""
    from backend.schemas.prescription_schema import Medicine
    sch = Medicine.model_json_schema()
    for k in ("line_index", "source_line", "evidence"):
        sch["properties"].pop(k, None)
        if k in sch.get("required", []):
            sch["required"].remove(k)
    sch.get("$defs", {}).pop("Evidence", None)
    sch.get("$defs", {}).pop("BoundingBox", None)
    return sch


def with_retries(call, tries: int = 6):
    """Retry 429 (rate limit) and 503 (overloaded) with backoff. Anything else fails at once."""
    import time

    def wrapped(text):
        for i in range(tries):
            try:
                return call(text)
            except Exception as exc:  # noqa: BLE001
                msg = str(exc)
                if i < tries - 1 and ("429" in msg or "503" in msg or "RESOURCE_EXHAUSTED" in msg or "UNAVAILABLE" in msg):
                    time.sleep(min(60, 5 * 2 ** i))
                    continue
                raise
    return wrapped


def gemini_caller(few_shot: bool):
    from google.genai import types

    from backend.gemini.config import GEMINI_MODEL, get_client
    client = get_client()
    shots = []
    if few_shot:
        rows = [json.loads(l) for l in TRAIN.read_text(encoding="utf-8").splitlines()]
        pick = [r for r in rows if "ambiguous" not in r["messages"][1]["content"]][:6] + \
               [r for r in rows if json.loads(r["messages"][2]["content"])["needs_pharmacist"]][-2:]
        for r in pick:
            shots += [types.Content(role="user", parts=[types.Part(text=r["messages"][1]["content"])]),
                      types.Content(role="model", parts=[types.Part(text=r["messages"][2]["content"])])]
    # Same structured-output contract as the real Gemini reader: a fair baseline, not a strawman.
    config = types.GenerateContentConfig(system_instruction=LINE_PROMPT, response_mime_type="application/json",
                                         response_json_schema=line_schema())

    def call(text):
        contents = shots + [types.Content(role="user", parts=[types.Part(text=text)])]
        return client.models.generate_content(model=GEMINI_MODEL, contents=contents, config=config).text or ""
    return with_retries(call), GEMINI_MODEL


def available(system: str):
    """-> (caller or None, model name or reason)."""
    if system == "rules_parser":
        return "rules", "rules_parser (code)"
    if system == "base_model":
        b, k, m = os.getenv("BENCH_BASE_API"), os.getenv("BENCH_BASE_KEY"), os.getenv("BENCH_BASE_MODEL")
        return (openai_caller(b, k, m), m) if (b and k and m) else (None, "BENCH_BASE_API/KEY/MODEL not set")
    if system in ("gemini_zero_shot", "gemini_few_shot"):
        if not os.getenv("GEMINI_API_KEY"):
            return None, "GEMINI_API_KEY not set"
        try:
            return gemini_caller(system == "gemini_few_shot")
        except ImportError as exc:
            return None, f"google-genai not installed ({exc})"
    if system == "fine_tuned":
        b, k, m = os.getenv("ADAPTION_API_BASE"), os.getenv("ADAPTION_API_KEY"), os.getenv("ADAPTION_MODEL")
        return (openai_caller(b, k, m), m) if (b and k and m) else (None, "ADAPTION_API_BASE/KEY/MODEL not set")
    return None, "derived"


# ------------------------------------------------------------------ run
def run_system(system: str, tests: list[dict]) -> str:
    path = OUT / "outputs" / f"{system}.jsonl"
    done = {}
    if path.exists():
        for l in path.read_text(encoding="utf-8").splitlines():
            r = json.loads(l)
            done[r["id"]] = r
    todo = [t for t in tests if t["id"] not in done]
    if not todo:
        return f"{system}: {len(done)} cached"
    caller, model = available(system)
    if caller is None:
        return f"{system}: skipped ({model})"

    def one(t):
        if caller == "rules":
            return {"id": t["id"], "valid": True, "medicine": parse_line(1, t["text"]), "model": model}
        try:
            raw = caller(t["text"])
        except Exception as exc:  # noqa: BLE001
            return {"id": t["id"], "valid": False, "error": f"{type(exc).__name__}: {str(exc)[:200]}",
                    "medicine": abstain_line(1, t["text"], "call failed"), "model": model}
        med, ok = to_medicine(t["text"], raw)
        return {"id": t["id"], "valid": ok, "raw": raw[:2000], "medicine": med, "model": model}

    # One call at a time by default: free API keys rate-limit parallel calls.
    workers = int(os.getenv("BENCH_WORKERS", "1"))
    path.parent.mkdir(parents=True, exist_ok=True)
    saved = errors = 0
    with ThreadPoolExecutor(max_workers=workers) as pool, open(path, "a", encoding="utf-8") as f:
        for r in pool.map(one, todo):
            if "error" in r:          # failed calls are NOT saved: the next run retries them
                errors += 1
                print(f"  call failed for {r['id']}: {r['error'][:120]}", flush=True)
                continue
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
            f.flush()
            saved += 1
    left = len(todo) - saved
    note = f"; {left} still missing, run the same command again" if left else ""
    return f"{system}: {saved} new answers saved ({errors} call errors{note}), model {model}"


def load(system: str) -> dict:
    path = OUT / "outputs" / f"{system}.jsonl"
    if not path.exists():
        return {}
    return {r["id"]: r for r in map(json.loads, path.read_text(encoding="utf-8").splitlines())}


def gate_outputs(tests) -> dict:
    """fine_tuned_gate: per field, accept only full agreement with no flag; else 'to pharmacist'."""
    ft, gm, rp = load("fine_tuned"), load("gemini_few_shot"), load("rules_parser")
    out = {}
    for t in tests:
        rows = [ft.get(t["id"]), gm.get(t["id"]), rp.get(t["id"])]
        if any(r is None for r in rows):
            continue
        meds = [r["medicine"] for r in rows]
        decision = {}
        for f in FIELDS:
            vals = [get(m, f) for m in meds]
            agree = all(same(f, vals[0], v) for v in vals[1:])
            ok_null = f == "max_per_day" or (f.startswith("dosage.") and all(get(m, "as_needed") is True for m in meds))
            accept = agree and not any(flagged(m, f) for m in meds) and (vals[0] is not None or ok_null)
            decision[f] = {"accepted": accept, "value": vals[0] if accept else None}
        out[t["id"]] = decision
    return out


# ------------------------------------------------------------------ score
def score(tests) -> dict:
    results = {}
    for system in SYSTEMS:
        if system == "fine_tuned_gate":
            dec = gate_outputs(tests)
            if not dec:
                continue
            r = {"n_lines": len(dec), "n_fields": 0, "auto_accepted": 0, "auto_correct": 0, "silent_wrong": 0,
                 "to_pharmacist": 0, "lines_to_pharmacist": 0, "per_lang": defaultdict(lambda: [0, 0, 0])}
            for t in tests:
                d = dec.get(t["id"])
                if d is None:
                    continue
                line_sent = False
                for f in FIELDS:
                    r["n_fields"] += 1
                    truth = get(t["label"], f)
                    pl = r["per_lang"][t["lang"]]
                    pl[0] += 1
                    if d[f]["accepted"]:
                        r["auto_accepted"] += 1
                        if same(f, d[f]["value"], truth):
                            r["auto_correct"] += 1
                            pl[1] += 1
                        else:
                            r["silent_wrong"] += 1
                            pl[2] += 1
                    else:
                        r["to_pharmacist"] += 1
                        line_sent = True
                r["lines_to_pharmacist"] += line_sent
            r["per_lang"] = {k: {"fields": v[0], "auto_correct": v[1], "silent_wrong": v[2]} for k, v in r["per_lang"].items()}
            results[system] = r
            continue

        outs = load(system)
        if not outs:
            continue
        r = {"n_lines": 0, "n_fields": 0, "field_exact": 0, "line_exact": 0, "silent_wrong": 0, "silent_wrong_lines": 0,
             "invalid": 0, "flag_tp": 0, "flag_fp": 0, "flag_fn": 0, "model": None,
             "per_lang": defaultdict(lambda: {"lines": 0, "line_exact": 0, "fields": 0, "field_exact": 0, "silent_wrong": 0}),
             "worst": []}
        for t in tests:
            o = outs.get(t["id"])
            if o is None:
                continue
            r["model"] = o.get("model")
            m, truth = o["medicine"], t["label"]
            r["n_lines"] += 1
            r["invalid"] += not o["valid"]
            pl = r["per_lang"][t["lang"]]
            pl["lines"] += 1
            wrong, silent = [], []
            for f in FIELDS:
                r["n_fields"] += 1
                pl["fields"] += 1
                if same(f, get(m, f), get(truth, f)):
                    r["field_exact"] += 1
                    pl["field_exact"] += 1
                else:
                    wrong.append(f)
                    if get(m, f) is not None and not flagged(m, f):
                        silent.append(f)
            if not wrong:
                r["line_exact"] += 1
                pl["line_exact"] += 1
            r["silent_wrong"] += len(silent)
            pl["silent_wrong"] += len(silent)
            r["silent_wrong_lines"] += bool(silent)
            said, should = bool(m.get("needs_pharmacist")), bool(truth["needs_pharmacist"])
            r["flag_tp"] += said and should
            r["flag_fp"] += said and not should
            r["flag_fn"] += should and not said
            if silent or wrong:
                r["worst"].append({"id": t["id"], "text": t["text"], "silent": silent, "wrong": wrong,
                                   "got": {f: get(m, f) for f in wrong}, "truth": {f: get(truth, f) for f in wrong}})
        r["worst"] = sorted(r["worst"], key=lambda w: (-len(w["silent"]), -len(w["wrong"])))[:5]
        r["per_lang"] = dict(r["per_lang"])
        results[system] = r
    return results


def markdown(results: dict, n_test: int) -> str:
    lines = [f"# Benchmark on {n_test} held-out lines", "",
             "Counts are x/n. Silent-wrong = answered, not flagged, wrong.", "",
             "| System | Model | Field exact | Line exact | Silent-wrong fields | Lines with a silent error | Flag precision | Flag recall | Invalid |",
             "|---|---|---|---|---|---|---|---|---|"]
    for s in SYSTEMS:
        r = results.get(s)
        if r is None or s == "fine_tuned_gate":
            continue
        tp, fp, fn = r["flag_tp"], r["flag_fp"], r["flag_fn"]
        lines.append(f"| {s} | {r['model']} | {r['field_exact']}/{r['n_fields']} | {r['line_exact']}/{r['n_lines']} | "
                     f"{r['silent_wrong']}/{r['n_fields']} | {r['silent_wrong_lines']}/{r['n_lines']} | "
                     f"{tp}/{tp + fp} | {tp}/{tp + fn} | {r['invalid']}/{r['n_lines']} |")
    g = results.get("fine_tuned_gate")
    if g:
        lines += ["", "## Deployed design: fine-tune + Gemini few-shot + rules parser, agreement gate", "",
                  f"- Fields auto-accepted: {g['auto_accepted']}/{g['n_fields']}",
                  f"- Of those, correct: {g['auto_correct']}/{g['auto_accepted']}",
                  f"- **Silent-wrong (accepted but wrong): {g['silent_wrong']}/{g['n_fields']}**",
                  f"- Fields sent to the pharmacist: {g['to_pharmacist']}/{g['n_fields']}",
                  f"- Lines with at least one field for the pharmacist: {g['lines_to_pharmacist']}/{g['n_lines']}"]
    lines += ["", "## Per language (field exact / silent-wrong)", "", "| System | " + " | ".join(("en", "hi", "ta", "mixed")) + " |",
              "|---|---|---|---|---|"]
    for s in SYSTEMS:
        r = results.get(s)
        if r is None or s == "fine_tuned_gate":
            continue
        cells = []
        for lang in ("en", "hi", "ta", "mixed"):
            p = r["per_lang"].get(lang)
            cells.append(f"{p['field_exact']}/{p['fields']} · {p['silent_wrong']}" if p else "-")
        lines.append(f"| {s} | " + " | ".join(cells) + " |")
    lines += ["", "## Five worst misses per system", ""]
    for s in SYSTEMS:
        r = results.get(s)
        if r is None or s == "fine_tuned_gate" or not r["worst"]:
            continue
        lines.append(f"**{s}**")
        for w in r["worst"]:
            lines.append(f"- `{w['text']}` silent: {w['silent'] or 'none'}; got {w['got']} expected {w['truth']}")
        lines.append("")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=SYSTEMS)
    ap.add_argument("--report", action="store_true")
    a = ap.parse_args()
    tests = json.loads(TEST.read_text(encoding="utf-8"))
    if not a.report:
        for s in ([a.only] if a.only else SYSTEMS[:-1]):
            print(run_system(s, tests))
    results = score(tests)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False, default=str), encoding="utf-8")
    md = markdown(results, len(tests))
    (OUT / "results.md").write_text(md, encoding="utf-8")
    print("\n" + md)


if __name__ == "__main__":
    main()
