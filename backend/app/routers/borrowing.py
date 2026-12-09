from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Book, BorrowTransaction, ReturnRecord, Student, User
from app.schemas import (
    BorrowRequestCreate,
    IssueBorrowRequest,
    RejectBorrowRequest,
    ResolveReturnRequest,
    ReturnBookRequest,
)
from app.services.auth_service import get_current_student, require_roles
from app.services.borrow_service import (
    approve_borrow_request,
    get_student_unpaid_fine_total,
    issue_borrow_transaction,
    reject_borrow_request,
    request_borrow_book,
    return_borrowed_book,
)
from app.services.settings_service import log_audit

router = APIRouter(prefix="/api", tags=["Borrowing & Returns"])


def _serialize_transaction(tx: BorrowTransaction, now: Optional[datetime] = None) -> dict:
    if now is None:
        now = datetime.now(timezone.utc).replace(tzinfo=None)

    days_remaining = None
    overdue_days = 0
    countdown_message = None
    is_overdue = False

    if tx.status == "issued" and tx.due_date:
        delta = (tx.due_date.date() - now.date()).days
        days_remaining = delta
        if delta < 0:
            is_overdue = True
            overdue_days = -delta
            projected_fine = overdue_days * float(tx.daily_fine_rate or 10.0)
            fine_display = int(projected_fine) if projected_fine == int(projected_fine) else projected_fine
            countdown_message = f"Your book is overdue by {overdue_days} day{'s' if overdue_days != 1 else ''}. Current fine: ₹{fine_display}."
        elif delta == 0:
            countdown_message = "Return your book today."
        else:
            countdown_message = f"Return your book in {delta} day{'s' if delta != 1 else ''}."

    fine_data = None
    if tx.fine_record:
        f = tx.fine_record
        rem = max(0.0, round(f.amount - f.paid_amount - f.waived_amount, 2))
        fine_data = {
            "id": f.id,
            "amount": f.amount,
            "paid_amount": f.paid_amount,
            "waived_amount": f.waived_amount,
            "remaining_amount": rem,
            "status": f.status,
            "overdue_days": f.overdue_days,
        }

    ret_data = None
    if tx.return_record:
        r = tx.return_record
        ret_data = {
            "id": r.id,
            "actual_return_date": r.actual_return_date.isoformat(),
            "condition_on_return": r.condition_on_return,
            "final_fine_amount": r.final_fine_amount,
            "resolution_status": r.resolution_status,
            "resolution_notes": r.resolution_notes,
            "receipt_number": r.receipt_number,
        }

    return {
        "id": tx.id,
        "status": tx.status,
        "student": {
            "id": tx.student.id,
            "usn": tx.student.usn,
            "full_name": tx.student.user.full_name,
            "email": tx.student.user.email,
            "department_code": tx.student.department.code if tx.student.department else None,
            "semester": tx.student.semester,
        },
        "book": {
            "id": tx.book.id,
            "title": tx.book.title,
            "author": tx.book.author,
            "shelf_number": tx.book.shelf_number,
            "department_code": tx.book.department.code if tx.book.department else None,
            "subject": tx.book.subject,
        },
        "copy": {
            "id": tx.copy.id,
            "copy_code": tx.copy.copy_code,
            "condition": tx.copy.condition,
            "status": tx.copy.status,
        }
        if tx.copy
        else None,
        "requested_at": tx.requested_at.isoformat() if tx.requested_at else None,
        "approved_at": tx.approved_at.isoformat() if tx.approved_at else None,
        "issue_date": tx.issue_date.isoformat() if tx.issue_date else None,
        "due_date": tx.due_date.isoformat() if tx.due_date else None,
        "return_date": tx.return_date.isoformat() if tx.return_date else None,
        "borrowing_period_days": tx.borrowing_period_days,
        "daily_fine_rate": tx.daily_fine_rate,
        "current_fine_amount": tx.current_fine_amount,
        "days_remaining": days_remaining,
        "overdue_days": overdue_days,
        "is_overdue": is_overdue,
        "countdown_message": countdown_message,
        "rejection_reason": tx.rejection_reason,
        "notes": tx.notes,
        "fine": fine_data,
        "return_record": ret_data,
        "is_demo": tx.is_demo,
    }


@router.post("/borrow/request", status_code=status.HTTP_201_CREATED)
def create_borrow_request(
    payload: BorrowRequestCreate,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    tx = request_borrow_book(db, student, payload.book_id, payload.notes)
    return _serialize_transaction(tx)


@router.get("/student/dashboard")
def get_student_dashboard(
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    txs = (
        db.query(BorrowTransaction)
        .filter(BorrowTransaction.student_id == student.id)
        .order_by(BorrowTransaction.requested_at.desc())
        .all()
    )
    serialized = [_serialize_transaction(t, now=now) for t in txs]

    currently_borrowed = [t for t in serialized if t["status"] == "issued"]
    pending_requests = [t for t in serialized if t["status"] in {"pending", "approved"}]
    history = [t for t in serialized if t["status"] in {"returned", "rejected", "cancelled"}]
    overdue_alerts = [t for t in currently_borrowed if t["is_overdue"]]
    upcoming_due = [t for t in currently_borrowed if not t["is_overdue"] and (t["days_remaining"] is not None and t["days_remaining"] <= 5)]

    outstanding_fines = get_student_unpaid_fine_total(db, student.id)

    # Recommended books for student's department & semester
    recommended = (
        db.query(Book)
        .filter(Book.department_id == student.department_id, Book.available_copies > 0)
        .order_by((Book.semester == student.semester).desc(), Book.id.asc())
        .limit(6)
        .all()
    )
    recent_books = db.query(Book).order_by(Book.created_at.desc(), Book.id.desc()).limit(6).all()

    def _mini_book(b: Book):
        return {
            "id": b.id,
            "title": b.title,
            "author": b.author,
            "department_code": b.department.code if b.department else None,
            "semester": b.semester,
            "subject": b.subject,
            "available_copies": b.available_copies,
            "total_copies": b.total_copies,
            "shelf_number": b.shelf_number,
            "accent_color": b.department.accent_color if b.department else "#064E3B",
        }

    return {
        "student": {
            "id": student.id,
            "full_name": student.user.full_name,
            "usn": student.usn,
            "email": student.user.email,
            "mobile_number": student.mobile_number,
            "department_id": student.department_id,
            "department_name": student.department.name if student.department else None,
            "department_code": student.department.code if student.department else None,
            "semester": student.semester,
            "borrowing_limit": student.borrowing_limit,
            "is_restricted": student.is_restricted,
            "restriction_reason": student.restriction_reason,
        },
        "summary": {
            "currently_borrowed_count": len(currently_borrowed),
            "pending_requests_count": len(pending_requests),
            "overdue_count": len(overdue_alerts),
            "outstanding_fines": outstanding_fines,
            "borrowing_limit": student.borrowing_limit,
        },
        "currently_borrowed": currently_borrowed,
        "pending_requests": pending_requests,
        "upcoming_due": upcoming_due,
        "overdue_alerts": overdue_alerts,
        "history": history,
        "recommended_books": [_mini_book(b) for b in recommended],
        "recently_added_books": [_mini_book(b) for b in recent_books],
    }


@router.get("/borrow/my-transactions")
def my_transactions(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    txs = (
        db.query(BorrowTransaction)
        .filter(BorrowTransaction.student_id == student.id)
        .order_by(BorrowTransaction.requested_at.desc())
        .all()
    )
    return [_serialize_transaction(t, now=now) for t in txs]


@router.get("/borrow/transactions")
def list_all_transactions(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    overdue_only: bool = Query(default=False),
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    query = db.query(BorrowTransaction)
    if status_filter and status_filter != "all":
        query = query.filter(BorrowTransaction.status == status_filter)
    if overdue_only:
        query = query.filter(BorrowTransaction.status == "issued", BorrowTransaction.due_date < now)
    txs = query.order_by(BorrowTransaction.requested_at.desc()).all()
    return [_serialize_transaction(t, now=now) for t in txs]


@router.post("/borrow/{tx_id}/approve")
def approve_borrow(
    tx_id: int,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    tx = approve_borrow_request(db, tx_id, librarian)
    return _serialize_transaction(tx)


@router.post("/borrow/{tx_id}/issue")
def issue_borrow(
    tx_id: int,
    payload: IssueBorrowRequest = IssueBorrowRequest(),
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    tx = issue_borrow_transaction(
        db,
        tx_id=tx_id,
        librarian=librarian,
        borrowing_period_days=payload.borrowing_period_days,
        copy_id=payload.copy_id,
        notes=payload.notes,
    )
    return _serialize_transaction(tx)


@router.post("/borrow/{tx_id}/reject")
def reject_borrow(
    tx_id: int,
    payload: RejectBorrowRequest,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    tx = reject_borrow_request(db, tx_id, librarian, payload.reason)
    return _serialize_transaction(tx)


@router.post("/borrow/{tx_id}/return")
def return_book(
    tx_id: int,
    payload: ReturnBookRequest = ReturnBookRequest(),
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    ret = return_borrowed_book(
        db,
        tx_id=tx_id,
        librarian=librarian,
        condition_on_return=payload.condition_on_return,
        resolution_notes=payload.resolution_notes,
    )
    return {
        "message": f"Book returned successfully. Receipt: {ret.receipt_number}",
        "return_record": {
            "id": ret.id,
            "transaction_id": ret.transaction_id,
            "receipt_number": ret.receipt_number,
            "condition_on_return": ret.condition_on_return,
            "final_fine_amount": ret.final_fine_amount,
            "resolution_status": ret.resolution_status,
            "actual_return_date": ret.actual_return_date.isoformat(),
        },
    }


@router.get("/returns/unresolved")
def list_unresolved_returns(
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    records = (
        db.query(ReturnRecord)
        .filter(ReturnRecord.resolution_status != "resolved")
        .order_by(ReturnRecord.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "transaction_id": r.transaction_id,
            "receipt_number": r.receipt_number,
            "book_title": r.transaction.book.title if r.transaction and r.transaction.book else None,
            "student_name": r.transaction.student.user.full_name if r.transaction and r.transaction.student else None,
            "student_usn": r.transaction.student.usn if r.transaction and r.transaction.student else None,
            "condition_on_return": r.condition_on_return,
            "resolution_status": r.resolution_status,
            "resolution_notes": r.resolution_notes,
            "actual_return_date": r.actual_return_date.isoformat(),
        }
        for r in records
    ]


@router.post("/returns/{return_id}/resolve")
def resolve_damaged_or_lost_return(
    return_id: int,
    payload: ResolveReturnRequest,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    record = db.query(ReturnRecord).filter(ReturnRecord.id == return_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Return record not found.")

    record.resolution_status = payload.resolution_status
    record.resolution_notes = payload.resolution_notes

    # If a damaged copy is repaired and marked resolved, restore copy to available if requested
    if payload.resolution_status == "repaired_restored" and record.transaction and record.transaction.copy:
        copy = record.transaction.copy
        if copy.status == "damaged":
            copy.status = "available"
            copy.condition = "Fair"
            record.transaction.book.available_copies += 1
        record.resolution_status = "resolved"

    log_audit(db, librarian.id, "return_issue_resolved", "return_record", record.id, {"notes": payload.resolution_notes})
    db.commit()
    return {"message": "Return issue updated.", "resolution_status": record.resolution_status}
