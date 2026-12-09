import os
import sys
from pathlib import Path

# Ensure Vercel serverless runtime resolves backend/app/* imports
BACKEND_DIR = Path(__file__).resolve().parent.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("VERCEL", "1")

from app.main import app, ensure_database_ready

ensure_database_ready()
