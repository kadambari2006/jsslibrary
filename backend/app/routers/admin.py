from collections import defaultdict
import csv
from datetime import datetime, timedelta, timezone
import io
import json
import os
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    AuditLog,
    Book,
    BookCopy,
    BorrowTransaction,
    Department,
    Donation,
    FineRecord,
    Notification,
    PaymentRecord,
    ReturnRecord,
    Student,
    User,
)
from app.schemas import DepartmentCreate, DepartmentUpdate, SettingsUpdateRequest, StudentUpdateAdmin
from app.services.auth_service import require_roles
from app.services.borrow_service import (
    get_student_unpaid_fine_total,
    issue_borrow_transaction,
    return_borrowed_book,
)
from app.services.fine_scheduler_service import run_daily_reminder_and_fine_job
from app.services.notification_service import create_notification
from app.services.settings_service import get_all_settings, log_audit, set_setting

router = APIRouter(prefix="/api", tags=["Admin, Analytics & Demo"])


@router.get("/admin/dashboard")
def get_admin_dashboard(
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    books = db.query(Book).all()
    copies = db.query(BookCopy).all()
    txs = db.query(BorrowTransaction).all()
    fines = db.query(FineRecord).all()
    donations = db.query(Donation).all()
    departments = db.query(Department).order_by(Department.id.asc()).all()
    students_count = db.query(Student).count()

    total_books = len(books)
    total_physical_copies = len(copies)
    available_copies = sum(1 for c in copies if c.status == "available")
    borrowed_copies = sum(1 for c in copies if c.status == "borrowed")
    reserved_copies = sum(1 for c in copies if c.status == "reserved")
    damaged_lost_copies = sum(1 for c in copies if c.status in {"damaged", "lost"})

    currently_borrowed = [t for t in txs if t.status == "issued"]
    overdue_books = [t for t in currently_borrowed if t.due_date and t.due_date.date() < now.date()]
    pending_borrow_requests = sum(1 for t in txs if t.status in {"pending", "approved"})
    pending_donations = sum(1 for d in donations if d.status == "pending")
    total_donations = len(donations)

    outstanding_fines = round(
        sum(max(0.0, f.amount - f.paid_amount - f.waived_amount) for f in fines if f.status in {"unpaid", "partial"}),
        2,
    )
    collected_fines = round(sum(f.paid_amount for f in fines), 2)
    waived_fines = round(sum(f.waived_amount for f in fines), 2)

    # Chart 1: Department-wise borrowing
    dept_borrow_counts = defaultdict(int)
    for t in txs:
        if t.book and t.book.department:
            dept_borrow_counts[t.book.department.code] += 1
    department_wise_borrowing = [
        {
            "department": d.code,
            "name": d.short_name,
            "borrowed": dept_borrow_counts[d.code],
            "books": sum(1 for b in books if b.department_id == d.id),
        }
        for d in departments
    ]

    # Chart 2: Most borrowed books
    book_counts = defaultdict(int)
    book_titles = {}
    for t in txs:
        if t.book:
            book_counts[t.book_id] += 1
            book_titles[t.book_id] = t.book.title
    most_borrowed_books = [
        {"title": book_titles[bid][:28] + ("..." if len(book_titles[bid]) > 28 else ""), "full_title": book_titles[bid], "count": cnt}
        for bid, cnt in sorted(book_counts.items(), key=lambda x: x[1], reverse=True)[:7]
    ]

    # Chart 3: Monthly borrowing trends (last 6 months based on tx dates + current month)
    monthly_map = defaultdict(lambda: {"borrowed": 0, "returned": 0})
    for t in txs:
        dt = t.issue_date or t.requested_at
        if dt:
            key = dt.strftime("%b %Y")
            monthly_map[key]["borrowed"] += 1
        if t.return_date:
            rkey = t.return_date.strftime("%b %Y")
            monthly_map[rkey]["returned"] += 1
    monthly_trends = [
        {"month": k, "borrowed": v["borrowed"], "returned": v["returned"]}
        for k, v in list(monthly_map.items())[-6:]
    ]

    # Chart 4: Overdue returns breakdown (active overdue vs late returned vs on-time returned)
    late_returned = sum(
        1
        for t in txs
        if t.status == "returned" and t.return_date and t.due_date and t.return_date.date() > t.due_date.date()
    )
    ontime_returned = sum(
        1
        for t in txs
        if t.status == "returned" and t.return_date and t.due_date and t.return_date.date() <= t.due_date.date()
    )
    overdue_returns_chart = [
        {"category": "On-Time Returned", "count": ontime_returned},
        {"category": "Returned Late", "count": late_returned},
        {"category": "Currently Overdue", "count": len(overdue_books)},
    ]

    # Chart 5: Fine collection
    fine_collection_chart = [
        {"name": "Collected (₹)", "amount": collected_fines},
        {"name": "Outstanding (₹)", "amount": outstanding_fines},
        {"name": "Waived (₹)", "amount": waived_fines},
    ]

    # Chart 6: Book inventory status
    inventory_status_chart = [
        {"status": "Available", "count": available_copies},
        {"status": "Borrowed", "count": borrowed_copies},
        {"status": "Reserved", "count": reserved_copies},
        {"status": "Damaged / Lost", "count": damaged_lost_copies},
    ]

    return {
        "stats": {
            "total_books": total_books,
            "total_physical_copies": total_physical_copies,
            "available_copies": available_copies,
            "currently_borrowed_books": len(currently_borrowed),
            "overdue_books": len(overdue_books),
            "registered_students": students_count,
            "pending_borrow_requests": pending_borrow_requests,
            "pending_book_donations": pending_donations,
            "outstanding_fines": outstanding_fines,
            "total_donations": total_donations,
            "collected_fines": collected_fines,
        },
        "charts": {
            "department_wise_borrowing": department_wise_borrowing,
            "most_borrowed_books": most_borrowed_books,
            "monthly_borrowing_trends": monthly_trends,
            "overdue_returns": overdue_returns_chart,
            "fine_collection": fine_collection_chart,
            "book_inventory_status": inventory_status_chart,
        },
    }


@router.get("/admin/students")
def list_students(
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    students = db.query(Student).order_by(Student.id.asc()).all()
    return [
        {
            "id": s.id,
            "user_id": s.user_id,
            "full_name": s.user.full_name,
            "email": s.user.email,
            "usn": s.usn,
            "mobile_number": s.mobile_number,
            "department_id": s.department_id,
            "department_code": s.department.code if s.department else None,
            "department_name": s.department.name if s.department else None,
            "semester": s.semester,
            "borrowing_limit": s.borrowing_limit,
            "is_restricted": s.is_restricted,
            "restriction_reason": s.restriction_reason,
            "active_borrows": sum(1 for t in s.transactions if t.status == "issued"),
            "outstanding_fines": get_student_unpaid_fine_total(db, s.id),
            "is_demo": s.is_demo,
        }
        for s in students
    ]


@router.put("/admin/students/{student_id}")
def update_student(
    student_id: int,
    payload: StudentUpdateAdmin,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(student, field, val)
    log_audit(db, librarian.id, "student_updated", "student", student.id)
    db.commit()
    return {"message": "Student record updated."}


@router.post("/admin/departments", status_code=201)
def create_department(
    payload: DepartmentCreate,
    admin_user: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    code = payload.code.strip().upper()
    if db.query(Department).filter(Department.code == code).first():
        raise HTTPException(status_code=400, detail="Department code already exists.")
    dept = Department(
        code=code,
        name=payload.name.strip(),
        short_name=payload.short_name.strip(),
        description=payload.description,
        subjects_json=json.dumps(payload.subjects),
        accent_color=payload.accent_color,
    )
    db.add(dept)
    log_audit(db, admin_user.id, "department_created", "department", None, {"code": code})
    db.commit()
    db.refresh(dept)
    return {"id": dept.id, "code": dept.code, "name": dept.name}


@router.put("/admin/departments/{dept_id}")
def update_department(
    dept_id: int,
    payload: DepartmentUpdate,
    admin_user: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found.")
    data = payload.model_dump(exclude_unset=True)
    if "subjects" in data:
        dept.subjects_json = json.dumps(data.pop("subjects"))
    for k, v in data.items():
        setattr(dept, k, v)
    log_audit(db, admin_user.id, "department_updated", "department", dept.id)
    db.commit()
    return {"message": "Department updated."}


@router.get("/admin/settings")
def read_settings(
    user: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    return get_all_settings(db)


@router.put("/admin/settings")
def update_settings(
    payload: SettingsUpdateRequest,
    admin_user: User = Depends(require_roles("admin", "librarian")),
    db: Session = Depends(get_db),
):
    for key, val in payload.model_dump(exclude_unset=True).items():
        set_setting(db, key, val)
    log_audit(db, admin_user.id, "settings_updated", "system", None, payload.model_dump(exclude_unset=True))
    db.commit()
    return get_all_settings(db)


@router.get("/admin/reports/export")
def export_csv_report(
    report_type: str = Query(default="books"),  # books, transactions, fines, overdue, donations
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    output = io.StringIO()
    writer = csv.writer(output)
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if report_type == "books":
        writer.writerow(["ID", "Title", "Author", "ISBN", "Publisher", "Edition", "Year", "Department", "Semester", "Subject", "Shelf", "Total Copies", "Available Copies", "Verified"])
        for b in db.query(Book).order_by(Book.id.asc()).all():
            writer.writerow([b.id, b.title, b.author, b.isbn or "", b.publisher or "", b.edition or "", b.publication_year or "", b.department.code if b.department else "", b.semester, b.subject, b.shelf_number, b.total_copies, b.available_copies, b.metadata_verified])
    elif report_type == "transactions":
        writer.writerow(["TX ID", "Student USN", "Student Name", "Book Title", "Copy Code", "Status", "Issue Date", "Due Date", "Return Date", "Fine Amount"])
        for t in db.query(BorrowTransaction).order_by(BorrowTransaction.id.desc()).all():
            writer.writerow([t.id, t.student.usn, t.student.user.full_name, t.book.title, t.copy.copy_code if t.copy else "", t.status, t.issue_date or "", t.due_date or "", t.return_date or "", t.current_fine_amount])
    elif report_type == "overdue":
        writer.writerow(["TX ID", "Student USN", "Student Name", "Mobile", "Book Title", "Due Date", "Overdue Days", "Accrued Fine"])
        for t in db.query(BorrowTransaction).filter(BorrowTransaction.status == "issued", BorrowTransaction.due_date < now).all():
            days = (now.date() - t.due_date.date()).days
            writer.writerow([t.id, t.student.usn, t.student.user.full_name, t.student.mobile_number, t.book.title, t.due_date.strftime("%Y-%m-%d"), days, t.current_fine_amount])
    elif report_type == "fines":
        writer.writerow(["Fine ID", "Student USN", "Student Name", "Book Title", "Overdue Days", "Total Fine", "Paid", "Waived", "Status", "Waive Reason"])
        for f in db.query(FineRecord).order_by(FineRecord.id.desc()).all():
            writer.writerow([f.id, f.student.usn, f.student.user.full_name, f.transaction.book.title if f.transaction and f.transaction.book else "", f.overdue_days, f.amount, f.paid_amount, f.waived_amount, f.status, f.waive_reason or ""])
    elif report_type == "donations":
        writer.writerow(["Donation ID", "Donor Name", "Email", "Title", "Author", "Department", "Subject", "Condition", "Status"])
        for d in db.query(Donation).order_by(Donation.id.desc()).all():
            writer.writerow([d.id, d.donor_name, d.donor_email, d.title, d.author, d.department.code if d.department else "", d.subject, d.condition, d.status])
    else:
        raise HTTPException(status_code=400, detail="Invalid report_type.")

    output.seek(0)
    filename = f"bookbridge_{report_type}_{now.strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/admin/audit-logs")
def get_audit_logs(
    admin_user: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(50).all()
    return [
        {
            "id": l.id,
            "actor_user_id": l.actor_user_id,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": json.loads(l.details_json or "{}"),
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.post("/admin/scheduler/run")
def trigger_scheduler_now(
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    stats = run_daily_reminder_and_fine_job(db)
    return {"message": "Daily reminder and fine calculation job executed.", "stats": stats}


@router.get("/cron/daily-fines")
def vercel_cron_daily_fines(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
):
    cron_secret = os.getenv("CRON_SECRET", "").strip()
    if cron_secret and authorization != f"Bearer {cron_secret}":
        raise HTTPException(status_code=401, detail="Unauthorized cron trigger.")
    stats = run_daily_reminder_and_fine_job(db)
    return {"status": "ok", "stats": stats}


# ==============================================================================
# DEMO MODE SIMULATION ENDPOINTS (actually update SQLite DB!)
# ==============================================================================

@router.post("/demo/simulate/{action}")
def simulate_demo_action(
    action: str,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if action == "issue_book":
        tx = (
            db.query(BorrowTransaction)
            .filter(BorrowTransaction.status.in_(["pending", "approved"]))
            .order_by(BorrowTransaction.requested_at.asc())
            .first()
        )
        if not tx:
            # Create a quick demo request for Aarav if none pending
            aarav = db.query(Student).filter(Student.usn == "1JS23CS001").first()
            copy = db.query(BookCopy).filter(BookCopy.status == "available").first()
            if not aarav or not copy:
                raise HTTPException(status_code=400, detail="No available books left to issue in demo.")
            copy.status = "reserved"
            copy.book.available_copies = max(0, copy.book.available_copies - 1)
            tx = BorrowTransaction(
                student_id=aarav.id,
                book_id=copy.book_id,
                copy_id=copy.id,
                status="pending",
                borrowing_period_days=14,
                daily_fine_rate=10.0,
                is_demo=True,
            )
            db.add(tx)
            db.commit()
            db.refresh(tx)

        issued = issue_borrow_transaction(db, tx.id, librarian)
        return {
            "action": action,
            "message": f"Issued '{issued.book.title}' to {issued.student.user.full_name} (Due: {issued.due_date.strftime('%d %b %Y')}). Issue confirmation notification dispatched.",
            "transaction_id": issued.id,
        }

    elif action == "send_reminder":
        tx = (
            db.query(BorrowTransaction)
            .filter(BorrowTransaction.status == "issued", BorrowTransaction.due_date >= now)
            .order_by(BorrowTransaction.due_date.asc())
            .first()
        )
        if not tx:
            raise HTTPException(status_code=400, detail="No upcoming active loans found to remind.")
        # Shift due date so it's 2 days from now and run real scheduler
        tx.due_date = now + timedelta(days=2)
        db.commit()
        stats = run_daily_reminder_and_fine_job(db, reference_date=now.date())
        return {
            "action": action,
            "message": f"Simulated 2-day return reminder for '{tx.book.title}' ({tx.student.user.full_name}).",
            "stats": stats,
        }

    elif action == "advance_overdue":
        tx = (
            db.query(BorrowTransaction)
            .filter(BorrowTransaction.status == "issued")
            .order_by(BorrowTransaction.due_date.asc())
            .first()
        )
        if not tx:
            raise HTTPException(status_code=400, detail="No active issued book found to advance into overdue.")
        # Move due date back by 2 days (or +2 more overdue days if already overdue)
        if tx.due_date and tx.due_date.date() < now.date():
            tx.due_date = tx.due_date - timedelta(days=2)
            tx.issue_date = (tx.issue_date or now) - timedelta(days=2)
        else:
            tx.issue_date = now - timedelta(days=16)
            tx.due_date = now - timedelta(days=2)
        db.commit()
        stats = run_daily_reminder_and_fine_job(db, reference_date=now.date())
        db.refresh(tx)
        return {
            "action": action,
            "message": f"Advanced '{tx.book.title}' ({tx.student.user.full_name}) into overdue status. Updated fine: ₹{int(tx.current_fine_amount)}.",
            "stats": stats,
            "transaction_id": tx.id,
        }

    elif action == "calculate_fines":
        stats = run_daily_reminder_and_fine_job(db, reference_date=now.date())
        return {
            "action": action,
            "message": f"Recalculated daily fines across {stats['checked_transactions']} active loans ({stats['newly_accrued_days']} newly accrued days).",
            "stats": stats,
        }

    elif action == "return_book":
        tx = (
            db.query(BorrowTransaction)
            .filter(BorrowTransaction.status == "issued")
            .order_by(BorrowTransaction.issue_date.desc())
            .first()
        )
        if not tx:
            raise HTTPException(status_code=400, detail="No currently issued book available to return.")
        ret = return_borrowed_book(db, tx.id, librarian, condition_on_return="Good", resolution_notes="Returned via Demo Mode Simulator.")
        return {
            "action": action,
            "message": f"Returned '{tx.book.title}' from {tx.student.user.full_name}. Receipt {ret.receipt_number}, Final Fine: ₹{int(ret.final_fine_amount)}.",
            "receipt_number": ret.receipt_number,
        }

    elif action == "process_donation":
        don = (
            db.query(Donation)
            .filter(Donation.status == "pending")
            .order_by(Donation.created_at.asc())
            .first()
        )
        if not don:
            dept = db.query(Department).first()
            aarav = db.query(Student).filter(Student.usn == "1JS23CS001").first()
            don = Donation(
                donor_student_id=aarav.id if aarav else None,
                donor_name=aarav.user.full_name if aarav else "Demo Donor",
                donor_email=aarav.user.email if aarav else "donor@bookbridge.edu",
                donor_mobile=aarav.mobile_number if aarav else "+919845011001",
                title="Data Structures Using C",
                author="Reema Thareja",
                department_id=dept.id,
                subject="Data Structures & Algorithms",
                edition="2nd Edition",
                condition="Good",
                status="pending",
                is_demo=True,
            )
            db.add(don)
            db.flush()

        don.status = "approved"
        don.reviewer_id = librarian.id
        don.reviewed_at = now
        don.review_notes = "Verified and approved via Demo Mode Simulator."
        if don.donor_student:
            create_notification(
                db=db,
                user_id=don.donor_student.user_id,
                notif_type="donation_approved",
                title=f"Donation Approved: {don.title}",
                message=f"Your donated book '{don.title}' has been verified and approved for exchange!",
                related_entity_type="donation",
                related_entity_id=don.id,
                is_demo=True,
            )
        db.commit()
        return {
            "action": action,
            "message": f"Verified and approved donation '{don.title}' from {don.donor_name}.",
            "donation_id": don.id,
        }

    else:
        raise HTTPException(status_code=400, detail=f"Unknown demo action '{action}'.")
