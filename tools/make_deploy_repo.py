"""
Build a clean folder with ONLY what the public website needs, for Render (or any Docker host).

    python tools/make_deploy_repo.py

Creates/refreshes ..\\dawai-dost-deploy next to this project. It never contains .env, the real
prescription photos (test_images/1-6.png), live_outputs/, data/ or tests/.
Push that folder to its own GitHub repo, and point Render at it (Docker, free instance).
Render environment variables to set by hand: GEMINI_API_KEY (from your .env) and
ADAPTION_API_KEY (printed below; the same password goes to the Colab cell).
"""
from __future__ import annotations

import secrets
import shutil
from pathlib import Path

from deploy_space import KEY_FILE, ROOT, stage

OUT = ROOT.parent / "dawai-dost-deploy"


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for p in OUT.iterdir():                     # refresh everything except the git history
        if p.name == ".git":
            continue
        shutil.rmtree(p) if p.is_dir() else p.unlink()
    stage(OUT)
    (OUT / ".gitignore").write_text(".env\n.env.*\n__pycache__/\nnode_modules/\ndist/\ndata/runtime/\n", encoding="utf-8")
    if not KEY_FILE.is_file():
        KEY_FILE.write_text(secrets.token_urlsafe(24), encoding="utf-8")
    print(f"Deploy folder ready: {OUT}")
    print(f"ADAPTION_API_KEY (keep private, never paste in chat): {KEY_FILE.read_text(encoding='utf-8').strip()}")


if __name__ == "__main__":
    main()
