import smtplib
from email.message import EmailMessage
from typing import Optional

import httpx
from sqlalchemy.orm import Session

from app.config import SMTP_PASSWORD, SMS_API_KEY
from app.models import Notification, User
from app.services.settings_service import get_bool_setting, get_int_setting, get_setting


def _dispatch_email(db: Session, recipient_email: str, subject: str, body: str) -> tuple[str, str]:
    """Send email only if enabled and configured; otherwise return simulated/skipped status honestly."""
    email_enabled = get_bool_setting(db, "email_enabled", False)
    smtp_host = get_setting(db, "smtp_host", "").strip()
    smtp_port = get_int_setting(db, "smtp_port", 587)
    smtp_user = get_setting(db, "smtp_user", "").strip()
    smtp_from = get_setting(db, "smtp_from", "library@bookbridge.edu").strip()

    if not email_enabled or not smtp_host or not smtp_user or not SMTP_PASSWORD:
        return (
            "simulated",
            f"Demo simulator only — SMTP provider not configured; no external email sent to {recipient_email}.",
        )
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = smtp_from
        msg["To"] = recipient_email
        msg.set_content(body)
        with smtplib.SMTP(smtp_host, smtp_port, timeout=10) as server:
            server.starttls()
            server.login(smtp_user, SMTP_PASSWORD)
            server.send_message(msg)
        return ("delivered", f"Email sent via {smtp_host}:{smtp_port} to {recipient_email}.")
    except Exception as exc:
        return ("failed", f"SMTP delivery error: {str(exc)}")


def _dispatch_sms(db: Session, mobile_number: str, body: str) -> tuple[str, str]:
    """Send SMS only if enabled and configured; otherwise return simulated status honestly."""
    sms_enabled = get_bool_setting(db, "sms_enabled", False)
    provider_url = get_setting(db, "sms_provider_url", "").strip()
    sender_id = get_setting(db, "sms_sender_id", "BKBRDG").strip()

    if not sms_enabled or not provider_url or not SMS_API_KEY:
        return (
            "simulated",
            f"Demo simulator only — SMS provider not configured; no external SMS sent to {mobile_number}.",
        )
    try:
        resp = httpx.post(
            provider_url,
            json={"to": mobile_number, "sender": sender_id, "message": body},
            headers={"Authorization": f"Bearer {SMS_API_KEY}"},
            timeout=10.0,
        )
        if resp.status_code < 300:
            return ("delivered", f"SMS sent via configured provider to {mobile_number}.")
        return ("failed", f"SMS provider returned HTTP {resp.status_code}.")
    except Exception as exc:
        return ("failed", f"SMS provider error: {str(exc)}")


def create_notification(
    db: Session,
    user_id: int,
    notif_type: str,
    title: str,
    message: str,
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[int] = None,
    dispatch_external: bool = True,
    is_demo: bool = False,
) -> Notification:
    """Always persist an in-app notification, plus honest email/SMS simulator records when requested."""
    in_app = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        message=message,
        channel="in_app",
        delivery_status="delivered",
        delivery_detail="Delivered to in-app Notification Centre.",
        is_read=False,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
        is_demo=is_demo,
    )
    db.add(in_app)

    if dispatch_external:
        user = db.query(User).filter(User.id == user_id).first()
        if user:
            email_status, email_detail = _dispatch_email(db, user.email, f"[BookBridge] {title}", message)
            db.add(
                Notification(
                    user_id=user_id,
                    type=notif_type,
                    title=title,
                    message=message,
                    channel="email",
                    delivery_status=email_status,
                    delivery_detail=email_detail,
                    is_read=True,
                    related_entity_type=related_entity_type,
                    related_entity_id=related_entity_id,
                    is_demo=is_demo,
                )
            )
            if user.student_profile and user.student_profile.mobile_number:
                sms_status, sms_detail = _dispatch_sms(db, user.student_profile.mobile_number, message)
                db.add(
                    Notification(
                        user_id=user_id,
                        type=notif_type,
                        title=title,
                        message=message,
                        channel="sms",
                        delivery_status=sms_status,
                        delivery_detail=sms_detail,
                        is_read=True,
                        related_entity_type=related_entity_type,
                        related_entity_id=related_entity_id,
                        is_demo=is_demo,
                    )
                )

    db.flush()
    return in_app
