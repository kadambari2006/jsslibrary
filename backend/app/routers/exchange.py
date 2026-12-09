import base64
from datetime import datetime, timezone
from pathlib import Path
import shutil
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.config import IS_VERCEL, UPLOAD_DIR
from app.database import get_db
from app.models import Book, BookCopy, Department, Donation, ExchangeRequest, Student, User
from app.schemas import (
    DonationCreate,
    DonationReviewRequest,
    ExchangeRequestCreate,
    ExchangeReviewRequest,
)
from app.services.auth_service import get_current_student, get_current_user, get_optional_user, require_roles
from app.services.notification_service import create_notification
from app.services.settings_service import log_audit

router = APIRouter(prefix="/api", tags=["Donations & Book Exchange"])


def _serialize_donation(d: Donation) -> dict:
    return {
        "id": d.id,
        "donor_student_id": d.donor_student_id,
        "donor_name": d.donor_name,
        "donor_email": d.donor_email,
        "donor_mobile": d.donor_mobile,
        "title": d.title,
        "author": d.author,
        "department_id": d.department_id,
        "department_code": d.department.code if d.department else None,
        "department_name": d.department.name if d.department else None,
        "subject": d.subject,
        "edition": d.edition,
        "condition": d.condition,
        "photo_url": d.photo_url,
        "is_available_for_exchange": d.is_available_for_exchange,
        "status": d.status,
        "review_notes": d.review_notes,
        "linked_book_id": d.linked_book_id,
        "is_demo": d.is_demo,
        "created_at": d.created_at.isoformat() if d.created_at else None,
        "reviewed_at": d.reviewed_at.isoformat() if d.reviewed_at else None,
    }


def _serialize_exchange(ex: ExchangeRequest) -> dict:
    return {
        "id": ex.id,
        "requester_student_id": ex.requester_student_id,
        "requester_name": ex.requester_student.user.full_name if ex.requester_student else None,
        "requester_usn": ex.requester_student.usn if ex.requester_student else None,
        "target_donation": _serialize_donation(ex.target_donation) if ex.target_donation else None,
        "offered_book_title": ex.offered_book_title,
        "offered_book_author": ex.offered_book_author,
        "offered_book_edition": ex.offered_book_edition,
        "offered_book_condition": ex.offered_book_condition,
        "message": ex.message,
        "status": ex.status,
        "review_notes": ex.review_notes,
        "is_demo": ex.is_demo,
        "created_at": ex.created_at.isoformat() if ex.created_at else None,
        "updated_at": ex.updated_at.isoformat() if ex.updated_at else None,
    }


@router.post("/uploads/image")
def upload_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        raise HTTPException(status_code=400, detail="Only PNG, JPG, JPEG, WEBP, or GIF images are allowed.")
    filename = f"{uuid.uuid4().hex}{ext}"

    if IS_VERCEL:
        raw = file.file.read(1_500_001)
        if len(raw) > 1_500_000:
            raise HTTPException(status_code=400, detail="Image too large for serverless upload (max 1.5 MB).")
        mime = file.content_type or f"image/{ext.lstrip('.')}"
        encoded = base64.b64encode(raw).decode("ascii")
        return {"url": f"data:{mime};base64,{encoded}", "filename": filename}

    dest = UPLOAD_DIR / filename
    with dest.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return {"url": f"/uploads/{filename}", "filename": filename}


@router.get("/donations")
def list_donations(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    department_id: Optional[int] = Query(default=None),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(Donation)
    if current_user and current_user.role in {"librarian", "admin"}:
        if status_filter and status_filter != "all":
            query = query.filter(Donation.status == status_filter)
    else:
        # Public / students only see verified approved donations available for exchange
        query = query.filter(Donation.status.in_(["approved", "added_to_inventory"]))
    if department_id:
        query = query.filter(Donation.department_id == department_id)
    rows = query.order_by(Donation.created_at.desc()).all()
    return [_serialize_donation(d) for d in rows]


@router.get("/donations/my")
def my_donations(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    rows = db.query(Donation).filter(Donation.donor_student_id == student.id).order_by(Donation.created_at.desc()).all()
    return [_serialize_donation(d) for d in rows]


@router.post("/donations", status_code=status.HTTP_201_CREATED)
def submit_donation(
    payload: DonationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=400, detail="Department not found.")

    student = current_user.student_profile if current_user.role == "student" else None
    donor_name = payload.donor_name or current_user.full_name
    donor_email = payload.donor_email or current_user.email
    donor_mobile = payload.donor_mobile or (student.mobile_number if student else "Not provided")

    # Never automatically add unverified donated books to active inventory; starts in 'pending'
    donation = Donation(
        donor_student_id=student.id if student else None,
        donor_name=donor_name.strip(),
        donor_email=donor_email.strip(),
        donor_mobile=donor_mobile.strip(),
        title=payload.title.strip(),
        author=payload.author.strip(),
        department_id=dept.id,
        subject=payload.subject.strip(),
        edition=payload.edition.strip() if payload.edition else None,
        condition=payload.condition,
        photo_url=payload.photo_url,
        is_available_for_exchange=payload.is_available_for_exchange,
        status="pending",
        is_demo=False,
    )
    db.add(donation)
    db.flush()

    create_notification(
        db=db,
        user_id=current_user.id,
        notif_type="donation_submitted",
        title=f"Donation Submitted: {donation.title}",
        message=f"Thank you for donating '{donation.title}'. It is pending librarian verification before listing.",
        related_entity_type="donation",
        related_entity_id=donation.id,
        dispatch_external=False,
    )
    log_audit(db, current_user.id, "donation_submitted", "donation", donation.id, {"title": donation.title})
    db.commit()
    db.refresh(donation)
    return _serialize_donation(donation)


@router.post("/donations/{donation_id}/review")
def review_donation(
    donation_id: int,
    payload: DonationReviewRequest,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    donation = db.query(Donation).filter(Donation.id == donation_id).first()
    if not donation:
        raise HTTPException(status_code=404, detail="Donation not found.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    action = payload.action.lower()
    if action not in {"approve", "reject", "add_to_inventory"}:
        raise HTTPException(status_code=400, detail="Action must be approve, reject, or add_to_inventory.")

    donation.reviewer_id = librarian.id
    donation.reviewed_at = now
    donation.review_notes = payload.review_notes

    if action == "reject":
        donation.status = "rejected"
        donation.is_available_for_exchange = False
        notif_title = f"Donation Not Accepted: {donation.title}"
        notif_msg = f"Your donation '{donation.title}' could not be accepted. Notes: {payload.review_notes or 'Condition or syllabus mismatch.'}"
    elif action == "approve":
        donation.status = "approved"
        notif_title = f"Donation Approved: {donation.title}"
        notif_msg = f"Your donated book '{donation.title}' has been verified by the librarian and is now listed for exchange."
    else:  # add_to_inventory
        donation.status = "added_to_inventory"
        donation.is_available_for_exchange = False
        existing_book = (
            db.query(Book)
            .filter(
                Book.title.ilike(donation.title),
                Book.author.ilike(donation.author),
                Book.department_id == donation.department_id,
            )
            .first()
        )
        if existing_book:
            copy_idx = existing_book.total_copies + 1
            db.add(
                BookCopy(
                    book_id=existing_book.id,
                    copy_code=f"{donation.department.code}-{existing_book.id:03d}-DON{copy_idx}",
                    condition=donation.condition,
                    status="available",
                    notes=f"Added from verified donation #{donation.id}",
                )
            )
            existing_book.total_copies += 1
            existing_book.available_copies += 1
            donation.linked_book_id = existing_book.id
        else:
            new_book = Book(
                title=donation.title,
                author=donation.author,
                edition=donation.edition,
                department_id=donation.department_id,
                semester=payload.semester,
                subject=donation.subject,
                description=payload.description or f"Verified student donation contributed by {donation.donor_name}.",
                cover_image_url=donation.photo_url,
                shelf_number=payload.shelf_number or f"{donation.department.code}-DON",
                metadata_verified=False,
                total_copies=1,
                available_copies=1,
            )
            db.add(new_book)
            db.flush()
            db.add(
                BookCopy(
                    book_id=new_book.id,
                    copy_code=f"{donation.department.code}-{new_book.id:03d}-C1",
                    condition=donation.condition,
                    status="available",
                    notes=f"Added from verified donation #{donation.id}",
                )
            )
            donation.linked_book_id = new_book.id

        notif_title = f"Donation Added to Library Catalogue: {donation.title}"
        notif_msg = f"Your verified donation '{donation.title}' has been added to the active BookBridge library inventory. Thank you!"

    if donation.donor_student:
        create_notification(
            db=db,
            user_id=donation.donor_student.user_id,
            notif_type="donation_approved",
            title=notif_title,
            message=notif_msg,
            related_entity_type="donation",
            related_entity_id=donation.id,
        )

    log_audit(db, librarian.id, f"donation_{action}", "donation", donation.id)
    db.commit()
    db.refresh(donation)
    return _serialize_donation(donation)


@router.get("/exchanges/my")
def my_exchanges(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(ExchangeRequest)
        .filter(ExchangeRequest.requester_student_id == student.id)
        .order_by(ExchangeRequest.created_at.desc())
        .all()
    )
    return [_serialize_exchange(r) for r in rows]


@router.get("/exchanges")
def list_all_exchanges(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    query = db.query(ExchangeRequest)
    if status_filter and status_filter != "all":
        query = query.filter(ExchangeRequest.status == status_filter)
    rows = query.order_by(ExchangeRequest.created_at.desc()).all()
    return [_serialize_exchange(r) for r in rows]


@router.post("/exchanges", status_code=status.HTTP_201_CREATED)
def create_exchange_request(
    payload: ExchangeRequestCreate,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    donation = db.query(Donation).filter(Donation.id == payload.target_donation_id).first()
    if not donation or donation.status != "approved" or not donation.is_available_for_exchange:
        raise HTTPException(status_code=400, detail="This donated book is not currently verified and available for exchange.")

    if donation.donor_student_id == student.id:
        raise HTTPException(status_code=400, detail="You cannot request an exchange on your own donated book.")

    ex = ExchangeRequest(
        requester_student_id=student.id,
        target_donation_id=donation.id,
        offered_book_title=payload.offered_book_title.strip(),
        offered_book_author=payload.offered_book_author.strip(),
        offered_book_edition=payload.offered_book_edition.strip() if payload.offered_book_edition else None,
        offered_book_condition=payload.offered_book_condition,
        message=payload.message.strip() if payload.message else None,
        status="pending",
    )
    db.add(ex)
    db.flush()

    create_notification(
        db=db,
        user_id=student.user_id,
        notif_type="exchange_updated",
        title=f"Exchange Requested: {donation.title}",
        message=f"Your exchange offer ('{ex.offered_book_title}' for '{donation.title}') is pending review.",
        related_entity_type="exchange_request",
        related_entity_id=ex.id,
        dispatch_external=False,
    )
    if donation.donor_student:
        create_notification(
            db=db,
            user_id=donation.donor_student.user_id,
            notif_type="exchange_updated",
            title=f"New Exchange Offer for {donation.title}",
            message=f"{student.user.full_name} offered '{ex.offered_book_title}' in exchange for your donated copy of '{donation.title}'.",
            related_entity_type="exchange_request",
            related_entity_id=ex.id,
        )

    log_audit(db, student.user_id, "exchange_requested", "exchange_request", ex.id)
    db.commit()
    db.refresh(ex)
    return _serialize_exchange(ex)


@router.post("/exchanges/{exchange_id}/review")
def review_exchange(
    exchange_id: int,
    payload: ExchangeReviewRequest,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    if payload.status not in {"approved", "rejected", "completed"}:
        raise HTTPException(status_code=400, detail="Status must be approved, rejected, or completed.")

    ex = db.query(ExchangeRequest).filter(ExchangeRequest.id == exchange_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exchange request not found.")

    ex.status = payload.status
    ex.reviewer_id = librarian.id
    ex.review_notes = payload.review_notes
    if payload.status == "completed" and ex.target_donation:
        ex.target_donation.is_available_for_exchange = False

    create_notification(
        db=db,
        user_id=ex.requester_student.user_id,
        notif_type="exchange_updated",
        title=f"Exchange Request {payload.status.title()}",
        message=f"Your exchange request for '{ex.target_donation.title}' is now {payload.status}. {payload.review_notes or ''}".strip(),
        related_entity_type="exchange_request",
        related_entity_id=ex.id,
    )
    log_audit(db, librarian.id, f"exchange_{payload.status}", "exchange_request", ex.id)
    db.commit()
    db.refresh(ex)
    return _serialize_exchange(ex)
