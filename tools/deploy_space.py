"""
Deploy Dawai Dost (backend + website) to a free Hugging Face Space.

    pip install huggingface_hub
    hf auth login                     # paste a WRITE token from huggingface.co/settings/tokens
    python tools/deploy_space.py      # first time: creates the Space and its secrets
    python tools/deploy_space.py      # later: uploads the new code (secrets are kept)

Uploads ONLY what the site needs. Never uploaded: .env, the real prescription photos
(test_images/1-6.png), live_outputs/, data/, tests/, node_modules.
GEMINI_API_KEY is read from your local .env and stored as a Space *secret* (not a file).
ADAPTION_API_KEY is a password shared by the Space and the Colab GPU; it is generated once
and kept in .adaption_key.txt on this laptop (git-ignored).
"""
from __future__ import annotations

import argparse
import os
import secrets
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEY_FILE = ROOT / ".adaption_key.txt"


def frontend_dir() -> Path:
    for name in ("frontend", "dd"):
        if (ROOT / name / "package.json").is_file():
            return ROOT / name
    sys.exit("Cannot find the website folder (frontend/ or dd/ with package.json) inside the project.")


def stage(dst: Path) -> None:
    ignore_py = shutil.ignore_patterns("__pycache__", "*.pyc")
    shutil.copytree(ROOT / "backend", dst / "backend", ignore=ignore_py)
    for f in ("run_api.py", "requirements.txt"):
        shutil.copy2(ROOT / f, dst / f)
    (dst / "test_images").mkdir()
    for f in sorted((ROOT / "test_images").glob("demo_*.png")):      # synthetic samples only
        shutil.copy2(f, dst / "test_images" / f.name)
    shutil.copytree(frontend_dir(), dst / "frontend",
                    ignore=shutil.ignore_patterns("node_modules", "dist", ".env*", ".vite"))
    (dst / "tools").mkdir()
    for f in ("__init__.py", "local_model.py", "colab_live.py"):   # for the Colab GPU: git clone the Space
        shutil.copy2(ROOT / "tools" / f, dst / "tools" / f)
    shutil.copy2(ROOT / "deploy" / "Dockerfile", dst / "Dockerfile")
    shutil.copy2(ROOT / "deploy" / "SPACE_README.md", dst / "README.md")
    leaked = [p for p in dst.rglob("*") if p.name.startswith(".env") or p.name in {f"{i}.png" for i in range(1, 7)}]
    if leaked:
        sys.exit(f"Refusing to upload private files: {leaked}")


def main() -> None:
    from dotenv import dotenv_values
    from huggingface_hub import HfApi

    ap = argparse.ArgumentParser()
    ap.add_argument("--name", default="dawai-dost", help="Space name (default dawai-dost)")
    a = ap.parse_args()

    api = HfApi()
    user = api.whoami()["name"]
    repo = f"{user}/{a.name}"
    api.create_repo(repo, repo_type="space", space_sdk="docker", exist_ok=True)

    gemini = dotenv_values(ROOT / ".env").get("GEMINI_API_KEY") or os.getenv("GEMINI_API_KEY")
    if not gemini:
        sys.exit("GEMINI_API_KEY not found in .env")
    if not KEY_FILE.is_file():
        KEY_FILE.write_text(secrets.token_urlsafe(24), encoding="utf-8")
    adaption_key = KEY_FILE.read_text(encoding="utf-8").strip()
    api.add_space_secret(repo, "GEMINI_API_KEY", gemini)
    api.add_space_secret(repo, "ADAPTION_API_KEY", adaption_key)
    fallback = dotenv_values(ROOT / ".env").get("GEMINI_FALLBACK_MODEL")
    if fallback:
        api.add_space_variable(repo, "GEMINI_FALLBACK_MODEL", fallback)

    with tempfile.TemporaryDirectory() as tmp:
        stage(Path(tmp))
        api.upload_folder(repo_id=repo, repo_type="space", folder_path=tmp,
                          delete_patterns=["backend/**", "tools/**", "frontend/**", "test_images/**", "*.py", "*.txt", "Dockerfile", "README.md"], commit_message="Deploy Dawai Dost")

    host = repo.replace("/", "-").replace("_", "-").lower()
    print("\nUploaded. The Space now builds (about 3-5 minutes).")
    print(f"  Build log : https://huggingface.co/spaces/{repo}")
    print(f"  Website   : https://{host}.hf.space")
    print("  Adaption password for Colab is in .adaption_key.txt (do not share it).")


if __name__ == "__main__":
    main()
