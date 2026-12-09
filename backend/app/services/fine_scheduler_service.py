from datetime import date, datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session

from app.models import (
    BorrowTransaction,
    FineAccrualLog,
    FineRecord,
    ReminderDispatchLog,
)
from app.services.notification_service import create_notification
from app.services.settings_service import log_audit


def _format_date_long(dt: datetime) -> str:
    return dt.strftime("%d %B %Y")


def _format_rupees(amount: float) -> str:
    if amount == int(amount):
        return f"₹{int(amount)}"
    return f"₹{amount:.2f}"


def build_issue_confirmation_message(student_name: str, book_title: str, issue_dt: datetime, due_dt: datetime, fine_rate: float) -> str:
    rate_str = _format_rupees(fine_rate)
    return (
        f"Dear {student_name},\n\n"
        f"You have successfully collected {book_title} from the library.\n\n"
        f"Issue Date: {_format_date_long(issue_dt)}\n"
        f"Return Date: {_format_date_long(due_dt)}\n\n"
        f"Please return the book on or before the recommended date.\n\n"
        f"Late return fine: {rate_str} per day.\n\n"
        f"Thank you for using BookBridge."
    )


def _milestone_sent(db: Session, transaction_id: int, milestone_key: str) -> bool:
    return (
        db.query(ReminderDispatchLog)
        .filter(
            ReminderDispatchLog.transaction_id == transaction_id,
            ReminderDispatchLog.milestone_key == milestone_key,
        )
        .first()
        is not None
    )


def _record_milestone(db: Session, transaction_id: int, milestone_key: str, ref_date: date):
    db.add(
        ReminderDispatchLog(
            transaction_id=transaction_id,
            milestone_key=milestone_key,
            dispatched_date=ref_date,
        )
    )


def sync_fine_for_transaction(
    db: Session,
    tx: BorrowTransaction,
    reference_date: Optional[date] = None,
) -> tuple[Optional[FineRecord], int]:
    """
    Idempotently calculate and persist overdue fines for a transaction up to reference_date (or return_date).
    Rules:
    - Never charge fines before due_date.
    - Start calculating from the calendar day strictly after due_date.
    - Stop calculating immediately on return_date.
    - Never double-charge the same calendar day (enforced via FineAccrualLog unique constraint).
    Returns (FineRecord or None, newly_accrued_days).
    """
    if not tx.due_date:
        return None, 0

    if reference_date is None:
        reference_date = datetime.now(timezone.utc).date()

    end_date = tx.return_date.date() if tx.return_date else reference_date
    due_d = tx.due_date.date()

    if end_date <= due_d:
        return tx.fine_record, 0

    overdue_days = (end_date - due_d).days
    rate = float(tx.daily_fine_rate or 10.0)

    fine = db.query(FineRecord).filter(FineRecord.transaction_id == tx.id).first()
    if not fine:
        fine = FineRecord(
            transaction_id=tx.id,
            student_id=tx.student_id,
            amount=0.0,
            paid_amount=0.0,
            waived_amount=0.0,
            status="unpaid",
            overdue_days=0,
            daily_rate=rate,
            is_demo=tx.is_demo,
        )
        db.add(fine)
        db.flush()

    existing_dates = {
        row.accrual_date
        for row in db.query(FineAccrualLog).filter(FineAccrualLog.fine_id == fine.id).all()
    }

    newly_accrued = 0
    cursor = due_d + timedelta(days=1)
    while cursor <= end_date:
        if cursor not in existing_dates:
            db.add(FineAccrualLog(fine_id=fine.id, accrual_date=cursor, amount=rate))
            fine.amount = round(float(fine.amount) + rate, 2)
            fine.last_accrued_date = cursor
            newly_accrued += 1
        cursor += timedelta(days=1)

    fine.overdue_days = max(fine.overdue_days, overdue_days)
    if fine.status != "waived":
        remaining = round(fine.amount - fine.paid_amount - fine.waived_amount, 2)
        if remaining <= 0 and fine.amount > 0:
            fine.status = "waived" if fine.waived_amount >= fine.amount else "paid"
        elif fine.paid_amount > 0 or fine.waived_amount > 0:
            fine.status = "partial"
        else:
            fine.status = "unpaid"

    tx.current_fine_amount = fine.amount
    tx.last_fine_calculated_date = end_date
    db.flush()
    return fine, newly_accrued


def run_daily_reminder_and_fine_job(db: Session, reference_date: Optional[date] = None) -> dict:
    """
    Daily scheduled check across all active 'issued' borrow transactions:
    - 2 days before due date: Upcoming return reminder
    - On due date: Return due today notification
    - 1st day after due date: Overdue notification + ₹rate accrual
    - Every additional overdue day: Updated fine notification + ₹rate/day accrual
    """
    if reference_date is None:
        reference_date = datetime.now(timezone.utc).date()

    active_txs = (
        db.query(BorrowTransaction)
        .filter(BorrowTransaction.status == "issued", BorrowTransaction.due_date.isnot(None))
        .all()
    )

    stats = {
        "checked_transactions": len(active_txs),
        "reminders_sent": 0,
        "fines_updated": 0,
        "newly_accrued_days": 0,
        "reference_date": reference_date.isoformat(),
    }

    for tx in active_txs:
        due_d = tx.due_date.date()
        days_remaining = (due_d - reference_date).days
        student = tx.student
        user = student.user if student else None
        book = tx.book
        if not user or not book:
            continue

        if days_remaining == 2:
            key = "due_in_2_days"
            if not _milestone_sent(db, tx.id, key):
                create_notification(
                    db=db,
                    user_id=user.id,
                    notif_type="return_reminder",
                    title=f"Return Reminder: {book.title}",
                    message=(
                        f"Dear {user.full_name}, your borrowed book '{book.title}' is due in 2 days "
                        f"on {_format_date_long(tx.due_date)}. Return on time to avoid the "
                        f"{_format_rupees(tx.daily_fine_rate)}/day late fine."
                    ),
                    related_entity_type="borrow_transaction",
                    related_entity_id=tx.id,
                    is_demo=tx.is_demo,
                )
                _record_milestone(db, tx.id, key, reference_date)
                stats["reminders_sent"] += 1

        elif days_remaining == 0:
            key = "due_today"
            if not _milestone_sent(db, tx.id, key):
                create_notification(
                    db=db,
                    user_id=user.id,
                    notif_type="return_due_today",
                    title=f"Return Due Today: {book.title}",
                    message=(
                        f"Dear {user.full_name}, '{book.title}' is due for return today "
                        f"({_format_date_long(tx.due_date)}). Late returns incur "
                        f"{_format_rupees(tx.daily_fine_rate)} per overdue day."
                    ),
                    related_entity_type="borrow_transaction",
                    related_entity_id=tx.id,
                    is_demo=tx.is_demo,
                )
                _record_milestone(db, tx.id, key, reference_date)
                stats["reminders_sent"] += 1

        elif days_remaining < 0:
            overdue_days = -days_remaining
            fine, newly_accrued = sync_fine_for_transaction(db, tx, reference_date=reference_date)
            if newly_accrued > 0:
                stats["fines_updated"] += 1
                stats["newly_accrued_days"] += newly_accrued

            total_fine = fine.amount if fine else 0.0
            outstanding = round(fine.amount - fine.paid_amount - fine.waived_amount, 2) if fine else 0.0

            if overdue_days == 1:
                key = "overdue_day_1"
                if not _milestone_sent(db, tx.id, key):
                    create_notification(
                        db=db,
                        user_id=user.id,
                        notif_type="overdue_notification",
                        title=f"Book Overdue: {book.title}",
                        message=(
                            f"Dear {user.full_name}, '{book.title}' was due on {_format_date_long(tx.due_date)} "
                            f"and is now overdue by 1 day. Current fine: {_format_rupees(outstanding)} "
                            f"({_format_rupees(tx.daily_fine_rate)}/day). Please return the book promptly."
                        ),
                        related_entity_type="borrow_transaction",
                        related_entity_id=tx.id,
                        is_demo=tx.is_demo,
                    )
                    _record_milestone(db, tx.id, key, reference_date)
                    stats["reminders_sent"] += 1
            else:
                key = f"overdue_{reference_date.isoformat()}"
                if not _milestone_sent(db, tx.id, key):
                    create_notification(
                        db=db,
                        user_id=user.id,
                        notif_type="fine_updated",
                        title=f"Overdue Fine Updated: {book.title}",
                        message=(
                            f"Dear {user.full_name}, '{book.title}' is overdue by {overdue_days} days. "
                            f"Updated total fine: {_format_rupees(total_fine)} "
                            f"(Outstanding: {_format_rupees(outstanding)}). Please return the book immediately."
                        ),
                        related_entity_type="borrow_transaction",
                        related_entity_id=tx.id,
                        is_demo=tx.is_demo,
                    )
                    _record_milestone(db, tx.id, key, reference_date)
                    stats["reminders_sent"] += 1

    log_audit(db, None, "daily_reminder_fine_job", "system", None, stats)
    db.commit()
    return stats
