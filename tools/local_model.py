"""
Run the Adaption fine-tune (exported weights) ourselves: benchmark it, or serve it.

    pip install torch transformers peft accelerate
    # benchmark the fine-tune on the 102 held-out lines (writes data/benchmark/outputs/fine_tuned.jsonl)
    python tools/local_model.py bench --weights ./adaption_weights
    # same prompt on the UNTRAINED base model (writes base_model.jsonl): the plan's base row
    python tools/local_model.py bench --base-only --weights ./adaption_weights   # base name read from the adapter
    # serve it for the app: then ADAPTION_API_BASE=http://localhost:8000/v1, ADAPTION_API_KEY=local, ADAPTION_MODEL=dawai-dost
    python tools/local_model.py serve --weights ./adaption_weights --port 8000
    then: python tools/benchmark.py --report
    # demo backup: the model's answers for prescriptions the laptop pipeline already transcribed
    python tools/local_model.py precompute live_outputs/pipeline/rx_*.json --weights ./adaption_weights --base Qwen/Qwen3.5-2B
    -> backend/adaption/precomputed/rx_<id>.json (copy these to the laptop, same folder)

--weights is the unzipped export. If it holds adapter_config.json it is a LoRA adapter and
the base named in its adapter_config.json is loaded under it (here togethercomputer/Qwen3.5-2B),
loaded as a vision+text model so module names match; the script stops if the adapter does not attach.
Otherwise it is a full model.

Prompt format: the fine-tune was trained on prompt -> completion with NO system message, so
the line is sent as the only user message. The base model gets LINE_PROMPT as a system
message ("same prompt" as the other baselines). Greedy decoding, so runs are repeatable.
Runs on a GPU if there is one (Colab: Runtime -> Change runtime type -> T4 GPU), else CPU (slow).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.adaption.reader import LINE_PROMPT  # noqa: E402

TEST = ROOT / "data" / "adaption" / "test_lines.json"
OUTPUTS = ROOT / "data" / "benchmark" / "outputs"


def _base_from_adapter(wpath: Path) -> str | None:
    try:
        return json.loads((wpath / "adapter_config.json").read_text())["base_model_name_or_path"]
    except Exception:  # noqa: BLE001
        return None


def _load_model(src: str, dtype):
    """Qwen3.5 is a vision+text model. Load it the same way it was trained so module names match the adapter."""
    from transformers import AutoModelForCausalLM
    try:
        from transformers import AutoModelForImageTextToText
        return AutoModelForImageTextToText.from_pretrained(src, torch_dtype=dtype), "image-text-to-text"
    except Exception as exc:  # noqa: BLE001
        print(f"(image-text-to-text load failed: {type(exc).__name__}: {str(exc)[:150]}; trying causal LM)", flush=True)
        return AutoModelForCausalLM.from_pretrained(src, torch_dtype=dtype), "causal-lm"


def load(weights: str | None, base: str | None, base_only: bool):
    import torch
    from transformers import AutoTokenizer

    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.bfloat16 if device == "cuda" else torch.float32
    wpath = Path(weights) if weights else None
    is_adapter = bool(wpath and (wpath / "adapter_config.json").exists())
    if is_adapter:
        base = base or _base_from_adapter(wpath) or "Qwen/Qwen3.5-2B"
        model_src = base
        tok_src = str(wpath) if (wpath / "tokenizer.json").exists() else base
    elif base_only:
        base = base or "Qwen/Qwen3.5-2B"
        model_src = tok_src = base
    else:
        if not wpath:
            raise SystemExit("--weights is required unless --base-only")
        model_src = tok_src = str(wpath)
    tok = AutoTokenizer.from_pretrained(tok_src)
    model, how = _load_model(model_src, dtype)
    model = model.to(device)
    print(f"device={device}  base={model_src}  loaded as {how}", flush=True)
    if is_adapter and not base_only:
        from peft import PeftModel
        model = PeftModel.from_pretrained(model, str(wpath)).to(device)
        lora = sum(1 for n, _ in model.named_modules() if n.endswith("lora_A"))
        nonzero = sum(1 for n, p in model.named_parameters() if "lora_B" in n and p.abs().sum().item() > 0)
        print(f"adapter attached: {lora} LoRA modules, {nonzero} with trained (non-zero) weights", flush=True)
        if lora == 0 or nonzero == 0:
            raise SystemExit("The adapter did not attach to the base model: results would be the UNTRAINED model. Stopping.")
    model.eval()
    return tok, model, device


def make_generate(tok, model, device, with_system: bool, max_new_tokens: int):
    import torch
    lock = Lock()

    def generate(line: str) -> str:
        messages = ([{"role": "system", "content": LINE_PROMPT}] if with_system else []) + \
                   [{"role": "user", "content": line}]
        try:
            prompt = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True,
                                             enable_thinking=False)
        except TypeError:
            prompt = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        ids = tok(prompt, return_tensors="pt").to(device)
        with lock, torch.no_grad():
            out = model.generate(**ids, max_new_tokens=max_new_tokens, do_sample=False,
                                 pad_token_id=tok.pad_token_id or tok.eos_token_id)
        text = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
        if "</think>" in text:  # drop any reasoning block a Qwen template may add
            text = text.split("</think>", 1)[1]
        return text.strip()
    return generate


def bench(args):
    from tools.benchmark import to_medicine
    name = "base_model" if args.base_only else "fine_tuned"
    tok, model, device = load(args.weights, args.base, args.base_only)
    gen = make_generate(tok, model, device, with_system=args.base_only, max_new_tokens=args.max_new_tokens)
    tests = json.loads(TEST.read_text(encoding="utf-8"))
    path = OUTPUTS / f"{name}.jsonl"
    done = set()
    if path.exists():
        done = {json.loads(l)["id"] for l in path.read_text(encoding="utf-8").splitlines()}
    OUTPUTS.mkdir(parents=True, exist_ok=True)
    base_name = args.base or (_base_from_adapter(Path(args.weights)) if args.weights else None) or "Qwen/Qwen3.5-2B"
    label = base_name if args.base_only else f"Adaption fine-tune of {base_name} ({Path(args.weights).name})"
    t0, n = time.time(), 0
    with open(path, "a", encoding="utf-8") as f:
        for t in tests:
            if t["id"] in done:
                continue
            raw = gen(t["text"])
            med, ok = to_medicine(t["text"], raw)
            f.write(json.dumps({"id": t["id"], "valid": ok, "raw": raw[:2000], "medicine": med, "model": label},
                               ensure_ascii=False) + "\n")
            f.flush()
            n += 1
            print(f"{n:3}/{len(tests) - len(done)}  {'ok ' if ok else 'BAD'}  {time.time() - t0:6.0f}s  {t['text'][:60]}",
                  flush=True)
    print(f"wrote {path}. Now: python tools/benchmark.py --report")


def precompute(args):
    """Pipeline output (live_outputs/pipeline/<id>.json) or a transcript file -> precomputed Adaption answer."""
    from datetime import datetime, timezone

    from backend.adaption.reader import PRECOMPUTED_DIR, _line_from_model, _strip_fences, abstain_line
    from backend.schemas.prescription_schema import SCHEMA_VERSION, ReaderOutput

    tok, model, device = load(args.weights, args.base, False)
    gen = make_generate(tok, model, device, with_system=False, max_new_tokens=args.max_new_tokens)
    base_name = args.base or _base_from_adapter(Path(args.weights)) or "Qwen/Qwen3.5-2B"
    for src in args.inputs:
        data = json.loads(Path(src).read_text(encoding="utf-8"))
        t = data.get("transcript") or data
        if not t or not t.get("lines"):
            print(f"skip {src}: no transcript in it (did transcription fail?)")
            continue
        pid = t["prescription_id"]
        meds, bad = [], []
        for line in t["lines"]:
            text = line.get("text")
            if not text:
                meds.append(abstain_line(line["line_index"], None, "nothing legible on this line"))
                continue
            raw = gen(text)
            try:
                meds.append(_line_from_model(line["line_index"], text, json.loads(_strip_fences(raw))))
            except Exception as exc:  # noqa: BLE001
                bad.append(line["line_index"])
                meds.append(abstain_line(line["line_index"], text, "output did not match the schema"))
            print(f"  {pid} line {line['line_index']}: {'ok' if line['line_index'] not in bad else 'BAD'}  {text[:60]}")
        out = ReaderOutput.model_validate({"schema_version": SCHEMA_VERSION, "prescription_id": pid,
                                           "reader": "adaption", "run_index": None, "medicines": meds}).model_dump(mode="json")
        out["_meta"] = {"model": f"Adaption fine-tune of {base_name}",
                        "made": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        "how": f"python tools/local_model.py precompute {src}", "invalid_lines": bad,
                        "transcript": t}
        PRECOMPUTED_DIR.mkdir(parents=True, exist_ok=True)
        dest = PRECOMPUTED_DIR / f"{pid}.json"
        dest.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"wrote {dest}")


def serve(args):
    tok, model, device = load(args.weights, args.base, False)
    gen = make_generate(tok, model, device, with_system=False, max_new_tokens=args.max_new_tokens)
    gen_lock = Lock()

    class H(BaseHTTPRequestHandler):
        def do_POST(self):
            if args.api_key and self.headers.get("Authorization", "") != f"Bearer {args.api_key}":
                self.send_error(403)
                return
            if not self.path.rstrip("/").endswith("/chat/completions"):
                self.send_error(404)
                return
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            user = [m["content"] for m in body.get("messages", []) if m.get("role") == "user"]
            with gen_lock:   # one GPU: one generation at a time
                text = gen(user[-1] if user else "")   # system message dropped: the fine-tune was trained without one
            out = json.dumps({"id": "local", "object": "chat.completion", "model": body.get("model", "dawai-dost"),
                              "choices": [{"index": 0, "finish_reason": "stop",
                                           "message": {"role": "assistant", "content": text}}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def do_GET(self):   # health check for the website's live/offline badge (no model call, no secrets)
            out = b'{"ok": true}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def log_message(self, fmt, *a):
            print("request:", fmt % a, flush=True)

    print(f"serving on http://localhost:{args.port}/v1/chat/completions", flush=True)
    ThreadingHTTPServer(("127.0.0.1", args.port), H).serve_forever()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=("bench", "serve", "try", "precompute"))
    ap.add_argument("inputs", nargs="*", help="precompute: live_outputs/pipeline/<id>.json files")
    ap.add_argument("--weights")
    ap.add_argument("--base", default=None, help="default: the base named in adapter_config.json")
    ap.add_argument("--base-only", action="store_true")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--api-key", default=None, help="serve: require 'Authorization: Bearer <key>' (use with a public tunnel)")
    ap.add_argument("--max-new-tokens", type=int, default=400)
    ap.add_argument("--line", default="Tab Montair LC 1-1-1 BD x 5 days")
    a = ap.parse_args()
    if a.mode == "bench":
        bench(a)
    elif a.mode == "serve":
        serve(a)
    elif a.mode == "precompute":
        precompute(a)
    else:
        tok, model, device = load(a.weights, a.base, a.base_only)
        print(make_generate(tok, model, device, a.base_only, a.max_new_tokens)(a.line))


if __name__ == "__main__":
    main()
