import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+pg8000://", 1)
elif DATABASE_URL.startswith("postgresql://") and "+pg8000" not in DATABASE_URL and "+psycopg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+pg8000://", 1)

DEFAULT_SQLITE_PATH = "/tmp/bookbridge.db" if IS_VERCEL else str(BASE_DIR / "bookbridge.db")
DB_PATH = os.getenv("BOOKBRIDGE_DB_PATH", DEFAULT_SQLITE_PATH)

DEFAULT_UPLOAD_DIR = "/tmp/bookbridge_uploads" if IS_VERCEL else str(BASE_DIR / "uploads")
UPLOAD_DIR = Path(os.getenv("BOOKBRIDGE_UPLOAD_DIR", DEFAULT_UPLOAD_DIR))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

SECRET_KEY = os.getenv("BOOKBRIDGE_SECRET_KEY", "bookbridge-dev-secret-key-change-in-production-2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("BOOKBRIDGE_TOKEN_EXPIRE_MINUTES", "1440"))

# Default configurable business rules (also persisted in system_settings table)
DEFAULT_BORROWING_DAYS = 14
DEFAULT_DAILY_FINE_RATE = 10.0
DEFAULT_BORROWING_LIMIT = 4

# Optional external email/SMS credentials from env (disabled if empty)
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM = os.getenv("SMTP_FROM", "library@bookbridge.edu")

SMS_PROVIDER_URL = os.getenv("SMS_PROVIDER_URL", "")
SMS_API_KEY = os.getenv("SMS_API_KEY", "")
SMS_SENDER_ID = os.getenv("SMS_SENDER_ID", "BKBRDG")
