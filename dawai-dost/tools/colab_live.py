"""
Run the Adaption fine-tune live for the deployed website, from a free Colab GPU.

In Colab (Runtime -> Change runtime type -> T4 GPU), one cell:

    !python tools/colab_live.py --weights /content/drive/MyDrive/dawai/adaption_weights.tgz \
        --space https://<you>-dawai-dost.hf.space --key <contents of .adaption_key.txt>

It: unpacks the weights, starts tools/local_model.py serve (password-protected) on the GPU,
opens a free Cloudflare tunnel, and registers the tunnel address with the Space.
Keep the cell running during the demo. Stop the cell (square button) to switch live Adaption off;
the website then shows Adaption as offline and keeps working with the other two readers.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Works on Colab (/content) and on Kaggle (/kaggle/working, which can run unattended for up to 12 h).
WORK = Path("/kaggle/working") if Path("/kaggle/working").is_dir() else Path("/content")
CLOUDFLARED = WORK / "cloudflared"


def sh(cmd: str) -> None:
    print("$", cmd, flush=True)
    subprocess.run(cmd, shell=True, check=True)


def weights_dir(path: str) -> str:
    p = Path(path)
    if p.is_dir():   # e.g. a Kaggle dataset folder; the adapter may sit a level or two deeper
        cfg = next(p.rglob("adapter_config.json"), None)
        if cfg is None:
            sys.exit(f"No adapter_config.json anywhere under {p}")
        return str(cfg.parent)
    out = WORK / "adaption_weights"
    if not (out / "adapter_config.json").is_file() and not any(out.rglob("adapter_config.json")):
        out.mkdir(parents=True, exist_ok=True)
        sh("apt-get -qq install -y zstd > /dev/null")
        sh(f'tar -I zstd -xf "{p}" -C {out} 2>/dev/null || tar -xzf "{p}" -C {out}')
    cfg = next(out.rglob("adapter_config.json"), None)
    if cfg is None:
        sys.exit("No adapter_config.json inside the weights file.")
    return str(cfg.parent)


def register(space: str, key: str, base: str) -> bool:
    req = urllib.request.Request(space.rstrip("/") + "/api/adaption", method="POST",
                                 data=json.dumps({"base": base}).encode(),
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read()).get("live_configured", False) == bool(base)
    except Exception as exc:  # noqa: BLE001
        print("register failed:", exc, flush=True)
        return False


def wait_for(proc: subprocess.Popen, log: Path, pattern: str, seconds: int) -> re.Match:
    for _ in range(seconds):
        m = re.search(pattern, log.read_text(errors="ignore")) if log.exists() else None
        if m:
            return m
        if proc.poll() is not None:
            print(log.read_text(errors="ignore")[-3000:])
            sys.exit("process stopped early (log above)")
        time.sleep(1)
    print(log.read_text(errors="ignore")[-3000:])
    sys.exit(f"timed out waiting for {pattern!r}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--weights", required=True, help="the exported .tgz (or an unpacked folder)")
    ap.add_argument("--space", required=True, help="https://<you>-dawai-dost.hf.space")
    ap.add_argument("--key", required=True, help="the password from .adaption_key.txt")
    ap.add_argument("--base", default="Qwen/Qwen3.5-2B")
    a = ap.parse_args()

    sh("pip -q install peft accelerate > /dev/null")
    wdir = weights_dir(a.weights)
    if not CLOUDFLARED.exists():
        sh(f"wget -q -O {CLOUDFLARED} https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64")
        CLOUDFLARED.chmod(0o755)

    model_log, tunnel_log = WORK / "model.log", WORK / "tunnel.log"
    print("Loading the model on the GPU (1-3 minutes)...", flush=True)
    model = subprocess.Popen([sys.executable, str(ROOT / "tools/local_model.py"), "serve", "--weights", wdir,
                              "--base", a.base, "--port", "8000", "--api-key", a.key],
                             cwd=ROOT, stdout=model_log.open("w"), stderr=subprocess.STDOUT)
    wait_for(model, model_log, r"serving on", 900)
    tunnel = subprocess.Popen([str(CLOUDFLARED), "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8000"],
                              stdout=tunnel_log.open("w"), stderr=subprocess.STDOUT)
    url = wait_for(tunnel, tunnel_log, r"https://[a-z0-9-]+\.trycloudflare\.com", 120).group(0)
    base = url + "/v1"
    time.sleep(5)   # let the tunnel's DNS settle
    if not register(a.space, a.key, base):
        sys.exit("Could not register with the Space. Check --space and --key.")
    print(f"\nLIVE: Adaption is connected to {a.space}\nKeep this cell running. Stop it to switch Adaption off.\n", flush=True)
    try:
        while True:
            time.sleep(60)   # re-register every minute: a Render restart forgets the address
            if model.poll() is not None or tunnel.poll() is not None:
                sys.exit("the model or the tunnel stopped; run the cell again")
            register(a.space, a.key, base)   # re-register in case the Space restarted
    except KeyboardInterrupt:
        pass
    finally:
        register(a.space, a.key, "")
        tunnel.terminate()
        model.terminate()
        print("Stopped. Adaption is offline on the website.")


if __name__ == "__main__":
    main()
