from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import FineRecord, Student, User
from app.schemas import FinePaymentRequest, FineWaiveRequest
from app.services.auth_service import get_current_student, require_roles
from app.services.borrow_service import record_fine_payment, waive_or_adjust_fine

router = APIRouter(prefix="/api/fines", tags=["Fines & Payments"])


def _serialize_fine(f: FineRecord) -> dict:
    remaining = max(0.0, round(f.amount - f.paid_amount - f.waived_amount, 2))
    return {
        "id": f.id,
        "transaction_id": f.transaction_id,
        "book_title": f.transaction.book.title if f.transaction and f.transaction.book else None,
        "due_date": f.transaction.due_date.isoformat() if f.transaction and f.transaction.due_date else None,
        "return_date": f.transaction.return_date.isoformat() if f.transaction and f.transaction.return_date else None,
        "student": {
            "id": f.student.id,
            "usn": f.student.usn,
            "full_name": f.student.user.full_name,
            "email": f.student.user.email,
        },
        "amount": f.amount,
        "paid_amount": f.paid_amount,
        "waived_amount": f.waived_amount,
        "remaining_amount": remaining,
        "status": f.status,
        "overdue_days": f.overdue_days,
        "daily_rate": f.daily_rate,
        "waive_reason": f.waive_reason,
        "payments": [
            {
                "id": p.id,
                "amount": p.amount,
                "payment_method": p.payment_method,
                "reference_number": p.reference_number,
                "notes": p.notes,
                "paid_at": p.paid_at.isoformat(),
            }
            for p in f.payments
        ],
        "is_demo": f.is_demo,
        "created_at": f.created_at.isoformat(),
    }


@router.get("/my")
def my_fines(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    fines = db.query(FineRecord).filter(FineRecord.student_id == student.id).order_by(FineRecord.created_at.desc()).all()
    return [_serialize_fine(f) for f in fines]


@router.get("")
def list_all_fines(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    query = db.query(FineRecord)
    if status_filter and status_filter != "all":
        query = query.filter(FineRecord.status == status_filter)
    fines = query.order_by(FineRecord.created_at.desc()).all()
    return [_serialize_fine(f) for f in fines]


@router.post("/{fine_id}/pay")
def pay_fine(
    fine_id: int,
    payload: FinePaymentRequest,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    fine = record_fine_payment(
        db=db,
        fine_id=fine_id,
        librarian=librarian,
        amount=payload.amount,
        payment_method=payload.payment_method,
        reference_number=payload.reference_number,
        notes=payload.notes,
    )
    return _serialize_fine(fine)


@router.post("/{fine_id}/waive")
def waive_fine(
    fine_id: int,
    payload: FineWaiveRequest,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    fine = waive_or_adjust_fine(
        db=db,
        fine_id=fine_id,
        librarian=librarian,
        waive_amount=payload.waive_amount,
        reason=payload.reason,
    )
    return _serialize_fine(fine)
