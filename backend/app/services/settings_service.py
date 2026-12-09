import json
from typing import Any, Optional
from sqlalchemy.orm import Session

from app.config import (
    DEFAULT_BORROWING_DAYS,
    DEFAULT_BORROWING_LIMIT,
    DEFAULT_DAILY_FINE_RATE,
    SMTP_FROM,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMS_PROVIDER_URL,
    SMS_SENDER_ID,
)
from app.models import AuditLog, SystemSetting

DEFAULT_SETTINGS = {
    "default_borrowing_days": str(DEFAULT_BORROWING_DAYS),
    "daily_fine_rate": str(DEFAULT_DAILY_FINE_RATE),
    "default_borrowing_limit": str(DEFAULT_BORROWING_LIMIT),
    "email_enabled": "false",
    "smtp_host": SMTP_HOST,
    "smtp_port": str(SMTP_PORT),
    "smtp_user": SMTP_USER,
    "smtp_from": SMTP_FROM,
    "sms_enabled": "false",
    "sms_provider_url": SMS_PROVIDER_URL,
    "sms_sender_id": SMS_SENDER_ID,
}


def ensure_default_settings(db: Session):
    for key, val in DEFAULT_SETTINGS.items():
        existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if not existing:
            db.add(SystemSetting(key=key, value=val))
    db.commit()


def get_setting(db: Session, key: str, default: Optional[str] = None) -> str:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if row is not None:
        return row.value
    return DEFAULT_SETTINGS.get(key, default if default is not None else "")


def get_int_setting(db: Session, key: str, fallback: int) -> int:
    try:
        return int(float(get_setting(db, key, str(fallback))))
    except (TypeError, ValueError):
        return fallback


def get_float_setting(db: Session, key: str, fallback: float) -> float:
    try:
        return float(get_setting(db, key, str(fallback)))
    except (TypeError, ValueError):
        return fallback


def get_bool_setting(db: Session, key: str, fallback: bool = False) -> bool:
    val = get_setting(db, key, "true" if fallback else "false").strip().lower()
    return val in {"1", "true", "yes", "on"}


def set_setting(db: Session, key: str, value: Any):
    str_val = str(value).lower() if isinstance(value, bool) else str(value)
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if row:
        row.value = str_val
    else:
        db.add(SystemSetting(key=key, value=str_val))


def get_all_settings(db: Session) -> dict:
    ensure_default_settings(db)
    return {
        "default_borrowing_days": get_int_setting(db, "default_borrowing_days", DEFAULT_BORROWING_DAYS),
        "daily_fine_rate": get_float_setting(db, "daily_fine_rate", DEFAULT_DAILY_FINE_RATE),
        "default_borrowing_limit": get_int_setting(db, "default_borrowing_limit", DEFAULT_BORROWING_LIMIT),
        "email_enabled": get_bool_setting(db, "email_enabled", False),
        "smtp_host": get_setting(db, "smtp_host", ""),
        "smtp_port": get_int_setting(db, "smtp_port", 587),
        "smtp_user": get_setting(db, "smtp_user", ""),
        "smtp_from": get_setting(db, "smtp_from", SMTP_FROM),
        "sms_enabled": get_bool_setting(db, "sms_enabled", False),
        "sms_provider_url": get_setting(db, "sms_provider_url", ""),
        "sms_sender_id": get_setting(db, "sms_sender_id", SMS_SENDER_ID),
        "email_credentials_configured": bool(get_setting(db, "smtp_host", "").strip() and get_setting(db, "smtp_user", "").strip()),
        "sms_credentials_configured": bool(get_setting(db, "sms_provider_url", "").strip()),
    }


def log_audit(
    db: Session,
    actor_user_id: Optional[int],
    action: str,
    entity_type: str,
    entity_id: Optional[int] = None,
    details: Optional[dict] = None,
):
    db.add(
        AuditLog(
            actor_user_id=actor_user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details_json=json.dumps(details or {}),
        )
    )
