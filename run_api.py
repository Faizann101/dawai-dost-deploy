"""Start the Dawai Dost API on port 5000 (see backend/api/app.py for the routes).

    python run_api.py              # this laptop only
    set HOST=0.0.0.0 & python run_api.py   (PowerShell: $env:HOST="0.0.0.0"; python run_api.py)
                                   # also reachable from a phone on the same Wi-Fi/hotspot (QR demo)
Quick check with no API keys:  curl -X POST "http://localhost:5000/api/prescriptions?replay=6&without_adaption=1"
"""
import os

from dotenv import load_dotenv

load_dotenv()
from backend.api.app import create_app  # noqa: E402

create_app().run(host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "5000")), debug=False, threaded=True)
