import os
from pathlib import Path

TRAINER_SECRET = os.environ.get("TRAINER_SECRET", "dev-only-trainer-secret")
ADAPTER_DIR = Path(os.environ.get("ADAPTER_DIR", "/data/adapters"))
ADAPTER_DIR.mkdir(parents=True, exist_ok=True)
