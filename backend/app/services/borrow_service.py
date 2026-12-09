from datetime import datetime, timedelta, timezone
from typing import Optional
import uuid
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database import immediate_transaction
from app.models import (
    Book,
    BookCopy,
    BorrowTransaction,
    FineRecord,
    PaymentRecord,
    ReturnRecord,
    Student,
    User,
)
from app.services.fine_scheduler_service import (
    build_issue_confirmation_message,
    sync_fine_for_transaction,
)
from app.services.notification_service import create_notification
from app.services.settings_service import get_float_setting, get_int_setting, log_audit


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_student_unpaid_fine_total(db: Session, student_id: int) -> float:
    fines = (
        db.query(FineRecord)
        .filter(FineRecord.student_id == student_id, FineRecord.status.in_(["unpaid", "partial"]))
        .all()
    )
    total = 0.0
    for f in fines:
        rem = round(f.amount - f.paid_amount - f.waived_amount, 2)
        if rem > 0:
            total += rem
    return round(total, 2)


def get_student_active_borrow_count(db: Session, student_id: int) -> int:
    return (
        db.query(BorrowTransaction)
        .filter(
            BorrowTransaction.student_id == student_id,
            BorrowTransaction.status.in_(["pending", "approved", "issued"]),
        )
        .count()
    )


def request_borrow_book(db: Session, student: Student, book_id: int, notes: Optional[str] = None) -> BorrowTransaction:
    with immediate_transaction(db):
        book = db.query(Book).filter(Book.id == book_id).first()
        if not book:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found.")

        if student.is_restricted:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Borrowing restricted: {student.restriction_reason or 'Contact librarian.'}",
            )

        unpaid = get_student_unpaid_fine_total(db, student.id)
        if unpaid > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You have outstanding fines of ₹{int(unpaid) if unpaid == int(unpaid) else unpaid:.2f}. Please settle fines before borrowing.",
            )

        # Prevent borrowing if student already has an overdue book
        now = utcnow()
        overdue_active = (
            db.query(BorrowTransaction)
            .filter(
                BorrowTransaction.student_id == student.id,
                BorrowTransaction.status == "issued",
                BorrowTransaction.due_date < now,
            )
            .first()
        )
        if overdue_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You have an overdue book. Return it before requesting new books.",
            )

        # Prevent duplicate active borrowing or pending request of the same book
        duplicate = (
            db.query(BorrowTransaction)
            .filter(
                BorrowTransaction.student_id == student.id,
                BorrowTransaction.book_id == book_id,
                BorrowTransaction.status.in_(["pending", "approved", "issued"]),
            )
            .first()
        )
        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You already have an active borrow or pending request for this title.",
            )

        active_count = get_student_active_borrow_count(db, student.id)
        if active_count >= student.borrowing_limit:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Borrowing limit reached ({student.borrowing_limit} active books/requests allowed).",
            )

        available_copy = (
            db.query(BookCopy)
            .filter(BookCopy.book_id == book_id, BookCopy.status == "available")
            .order_by(BookCopy.id.asc())
            .first()
        )
        if not available_copy or book.available_copies <= 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="All copies of this book are currently borrowed or unavailable.",
            )

        # Reserve the physical copy atomically inside BEGIN IMMEDIATE so two students cannot claim it simultaneously
        available_copy.status = "reserved"
        book.available_copies = max(0, book.available_copies - 1)

        default_days = get_int_setting(db, "default_borrowing_days", 14)
        fine_rate = get_float_setting(db, "daily_fine_rate", 10.0)

        tx = BorrowTransaction(
            student_id=student.id,
            book_id=book_id,
            copy_id=available_copy.id,
            status="pending",
            requested_at=now,
            borrowing_period_days=default_days,
            daily_fine_rate=fine_rate,
            notes=notes,
        )
        db.add(tx)
        db.flush()

        create_notification(
            db=db,
            user_id=student.user_id,
            notif_type="borrow_request_submitted",
            title=f"Borrow Request Submitted: {book.title}",
            message=f"Your request to borrow '{book.title}' (Copy {available_copy.copy_code}) has been submitted for librarian approval.",
            related_entity_type="borrow_transaction",
            related_entity_id=tx.id,
            dispatch_external=False,
        )
        log_audit(db, student.user_id, "borrow_requested", "borrow_transaction", tx.id, {"book_id": book_id, "copy_code": available_copy.copy_code})

    db.refresh(tx)
    return tx


def approve_borrow_request(db: Session, tx_id: int, librarian: User) -> BorrowTransaction:
    with immediate_transaction(db):
        tx = db.query(BorrowTransaction).filter(BorrowTransaction.id == tx_id).first()
        if not tx:
            raise HTTPException(status_code=404, detail="Borrow transaction not found.")
        if tx.status != "pending":
            raise HTTPException(status_code=400, detail=f"Cannot approve transaction in '{tx.status}' status.")

        tx.status = "approved"
        tx.approved_at = utcnow()
        tx.approved_by_id = librarian.id

        create_notification(
            db=db,
            user_id=tx.student.user_id,
            notif_type="borrow_request_approved",
            title=f"Borrow Request Approved: {tx.book.title}",
            message=f"Your borrow request for '{tx.book.title}' has been approved. Please collect Copy {tx.copy.copy_code if tx.copy else ''} from Shelf {tx.book.shelf_number}.",
            related_entity_type="borrow_transaction",
            related_entity_id=tx.id,
        )
        log_audit(db, librarian.id, "borrow_approved", "borrow_transaction", tx.id)

    db.refresh(tx)
    return tx


def issue_borrow_transaction(
    db: Session,
    tx_id: int,
    librarian: User,
    borrowing_period_days: Optional[int] = None,
    copy_id: Optional[int] = None,
    notes: Optional[str] = None,
) -> BorrowTransaction:
    with immediate_transaction(db):
        tx = db.query(BorrowTransaction).filter(BorrowTransaction.id == tx_id).first()
        if not tx:
            raise HTTPException(status_code=404, detail="Borrow transaction not found.")
        if tx.status not in {"pending", "approved"}:
            raise HTTPException(status_code=400, detail=f"Cannot issue transaction in '{tx.status}' status.")

        book = tx.book
        student = tx.student

        # Resolve physical copy atomically
        chosen_copy = tx.copy
        if copy_id and (not chosen_copy or chosen_copy.id != copy_id):
            new_copy = db.query(BookCopy).filter(BookCopy.id == copy_id, BookCopy.book_id == book.id).first()
            if not new_copy or new_copy.status != "available":
                raise HTTPException(status_code=409, detail="Selected physical copy is not available.")
            if chosen_copy and chosen_copy.status == "reserved":
                chosen_copy.status = "available"
                book.available_copies += 1
            new_copy.status = "borrowed"
            book.available_copies = max(0, book.available_copies - 1)
            chosen_copy = new_copy
            tx.copy_id = chosen_copy.id
        elif chosen_copy:
            if chosen_copy.status == "borrowed":
                raise HTTPException(status_code=409, detail="This physical copy is already borrowed by another student.")
            if chosen_copy.status == "available":
                book.available_copies = max(0, book.available_copies - 1)
            chosen_copy.status = "borrowed"
        else:
            avail = db.query(BookCopy).filter(BookCopy.book_id == book.id, BookCopy.status == "available").first()
            if not avail:
                raise HTTPException(status_code=409, detail="No available copies left to issue.")
            avail.status = "borrowed"
            book.available_copies = max(0, book.available_copies - 1)
            tx.copy_id = avail.id
            chosen_copy = avail

        now = utcnow()
        days = borrowing_period_days or tx.borrowing_period_days or get_int_setting(db, "default_borrowing_days", 14)
        fine_rate = get_float_setting(db, "daily_fine_rate", 10.0)

        if not tx.approved_at:
            tx.approved_at = now
            tx.approved_by_id = librarian.id
        tx.status = "issued"
        tx.issue_date = now
        tx.due_date = now + timedelta(days=days)
        tx.borrowing_period_days = days
        tx.daily_fine_rate = fine_rate
        if notes:
            tx.notes = notes

        confirmation_msg = build_issue_confirmation_message(
            student_name=student.user.full_name,
            book_title=book.title,
            issue_dt=tx.issue_date,
            due_dt=tx.due_date,
            fine_rate=fine_rate,
        )
        create_notification(
            db=db,
            user_id=student.user_id,
            notif_type="book_issued",
            title=f"Book Issued: {book.title}",
            message=confirmation_msg,
            related_entity_type="borrow_transaction",
            related_entity_id=tx.id,
            is_demo=tx.is_demo,
        )
        log_audit(
            db,
            librarian.id,
            "book_issued",
            "borrow_transaction",
            tx.id,
            {"copy_code": chosen_copy.copy_code, "due_date": tx.due_date.isoformat(), "days": days},
        )

    db.refresh(tx)
    return tx


def reject_borrow_request(db: Session, tx_id: int, librarian: User, reason: str) -> BorrowTransaction:
    with immediate_transaction(db):
        tx = db.query(BorrowTransaction).filter(BorrowTransaction.id == tx_id).first()
        if not tx:
            raise HTTPException(status_code=404, detail="Borrow transaction not found.")
        if tx.status not in {"pending", "approved"}:
            raise HTTPException(status_code=400, detail=f"Cannot reject transaction in '{tx.status}' status.")

        if tx.copy and tx.copy.status == "reserved":
            tx.copy.status = "available"
            tx.book.available_copies += 1

        tx.status = "rejected"
        tx.rejection_reason = reason
        tx.approved_by_id = librarian.id

        create_notification(
            db=db,
            user_id=tx.student.user_id,
            notif_type="borrow_request_rejected",
            title=f"Borrow Request Declined: {tx.book.title}",
            message=f"Your request for '{tx.book.title}' was declined. Reason: {reason}",
            related_entity_type="borrow_transaction",
            related_entity_id=tx.id,
        )
        log_audit(db, librarian.id, "borrow_rejected", "borrow_transaction", tx.id, {"reason": reason})

    db.refresh(tx)
    return tx


def return_borrowed_book(
    db: Session,
    tx_id: int,
    librarian: User,
    condition_on_return: str = "Good",
    resolution_notes: Optional[str] = None,
) -> ReturnRecord:
    if condition_on_return not in {"Good", "Damaged", "Lost"}:
        raise HTTPException(status_code=400, detail="Condition must be Good, Damaged, or Lost.")

    with immediate_transaction(db):
        tx = db.query(BorrowTransaction).filter(BorrowTransaction.id == tx_id).first()
        if not tx:
            raise HTTPException(status_code=404, detail="Borrow transaction not found.")
        if tx.status != "issued":
            raise HTTPException(status_code=400, detail="Only currently issued books can be returned.")

        now = utcnow()
        tx.return_date = now
        tx.status = "returned"

        # Calculate final overdue fine up to return date and stop further accrual
        fine, _ = sync_fine_for_transaction(db, tx, reference_date=now.date())
        final_fine = fine.amount if fine else 0.0

        copy = tx.copy
        book = tx.book
        resolution_status = "resolved"
        if copy:
            if condition_on_return == "Good":
                copy.condition = "Good"
                copy.status = "available"
                book.available_copies += 1
            elif condition_on_return == "Damaged":
                copy.condition = "Damaged"
                copy.status = "damaged"
                resolution_status = "pending_damage_review"
            else:  # Lost
                copy.condition = "Lost"
                copy.status = "lost"
                resolution_status = "pending_loss_settlement"

        receipt_no = f"BB-RET-{now.strftime('%Y%m%d')}-{tx.id:04d}-{uuid.uuid4().hex[:4].upper()}"
        ret_record = ReturnRecord(
            transaction_id=tx.id,
            copy_id=copy.id if copy else 0,
            returned_by_student_id=tx.student_id,
            processed_by_user_id=librarian.id,
            actual_return_date=now,
            condition_on_return=condition_on_return,
            final_fine_amount=final_fine,
            resolution_status=resolution_status,
            resolution_notes=resolution_notes,
            receipt_number=receipt_no,
        )
        db.add(ret_record)
        db.flush()

        fine_note = f" Final overdue fine: ₹{int(final_fine) if final_fine == int(final_fine) else final_fine:.2f}." if final_fine > 0 else " No overdue fine incurred."
        condition_note = "" if condition_on_return == "Good" else f" Marked as {condition_on_return} for administrative review."
        create_notification(
            db=db,
            user_id=tx.student.user_id,
            notif_type="book_returned",
            title=f"Book Returned: {book.title}",
            message=f"Thank you for returning '{book.title}'. Receipt: {receipt_no}.{fine_note}{condition_note}",
            related_entity_type="return_record",
            related_entity_id=ret_record.id,
            is_demo=tx.is_demo,
        )
        log_audit(
            db,
            librarian.id,
            "book_returned",
            "return_record",
            ret_record.id,
            {"condition": condition_on_return, "final_fine": final_fine, "receipt": receipt_no},
        )

    db.refresh(ret_record)
    return ret_record


def record_fine_payment(
    db: Session,
    fine_id: int,
    librarian: User,
    amount: float,
    payment_method: str = "Cash",
    reference_number: Optional[str] = None,
    notes: Optional[str] = None,
) -> FineRecord:
    with immediate_transaction(db):
        fine = db.query(FineRecord).filter(FineRecord.id == fine_id).first()
        if not fine:
            raise HTTPException(status_code=404, detail="Fine record not found.")

        remaining = round(fine.amount - fine.paid_amount - fine.waived_amount, 2)
        if remaining <= 0:
            raise HTTPException(status_code=400, detail="This fine is already settled.")
        if amount > remaining + 0.01:
            raise HTTPException(status_code=400, detail=f"Payment exceeds remaining fine balance of ₹{remaining:.2f}.")

        pay_amt = min(round(amount, 2), remaining)
        ref = reference_number or f"BB-PAY-{utcnow().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
        payment = PaymentRecord(
            fine_id=fine.id,
            student_id=fine.student_id,
            amount=pay_amt,
            payment_method=payment_method,
            reference_number=ref,
            recorded_by_id=librarian.id,
            notes=notes,
        )
        db.add(payment)

        fine.paid_amount = round(fine.paid_amount + pay_amt, 2)
        new_rem = round(fine.amount - fine.paid_amount - fine.waived_amount, 2)
        fine.status = "paid" if new_rem <= 0 else "partial"

        create_notification(
            db=db,
            user_id=fine.student.user_id,
            notif_type="fine_paid",
            title="Fine Payment Recorded",
            message=f"Payment of ₹{pay_amt:.2f} received ({payment_method}, Ref: {ref}). Remaining fine balance: ₹{max(0.0, new_rem):.2f}.",
            related_entity_type="fine_record",
            related_entity_id=fine.id,
            is_demo=fine.is_demo,
        )
        log_audit(db, librarian.id, "fine_payment_recorded", "fine_record", fine.id, {"amount": pay_amt, "ref": ref})

    db.refresh(fine)
    return fine


def waive_or_adjust_fine(
    db: Session,
    fine_id: int,
    librarian: User,
    waive_amount: float,
    reason: str,
) -> FineRecord:
    with immediate_transaction(db):
        fine = db.query(FineRecord).filter(FineRecord.id == fine_id).first()
        if not fine:
            raise HTTPException(status_code=404, detail="Fine record not found.")

        max_waivable = round(fine.amount - fine.paid_amount, 2)
        if waive_amount > max_waivable + 0.01:
            raise HTTPException(status_code=400, detail=f"Waive amount cannot exceed unpaid balance (₹{max_waivable:.2f}).")

        fine.waived_amount = min(round(waive_amount, 2), max_waivable)
        fine.waive_reason = reason
        fine.adjusted_by_id = librarian.id
        rem = round(fine.amount - fine.paid_amount - fine.waived_amount, 2)
        if rem <= 0:
            fine.status = "waived" if fine.paid_amount == 0 else "paid"
        else:
            fine.status = "partial"

        create_notification(
            db=db,
            user_id=fine.student.user_id,
            notif_type="fine_updated",
            title="Fine Adjusted / Waived",
            message=f"Librarian waived ₹{fine.waived_amount:.2f} on your fine. Reason: {reason}. Remaining balance: ₹{max(0.0, rem):.2f}.",
            related_entity_type="fine_record",
            related_entity_id=fine.id,
            is_demo=fine.is_demo,
        )
        log_audit(db, librarian.id, "fine_waived", "fine_record", fine.id, {"waived_amount": fine.waived_amount, "reason": reason})

    db.refresh(fine)
    return fine
