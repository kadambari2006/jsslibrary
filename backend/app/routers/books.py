import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Book, BookCopy, BorrowTransaction, Department, SavedBook, Student, User
from app.schemas import BookCopyCreate, BookCreate, BookUpdate
from app.services.auth_service import get_current_student, get_optional_user, require_roles
from app.services.settings_service import log_audit

router = APIRouter(prefix="/api", tags=["Books & Departments"])


def _serialize_book(book: Book, saved_book_ids: Optional[set[int]] = None, include_copies: bool = False) -> dict:
    conditions = sorted({c.condition for c in book.copies if c.status != "lost"})
    data = {
        "id": book.id,
        "title": book.title,
        "author": book.author,
        "isbn": book.isbn,
        "publisher": book.publisher,
        "edition": book.edition,
        "publication_year": book.publication_year,
        "department_id": book.department_id,
        "department_code": book.department.code if book.department else None,
        "department_name": book.department.name if book.department else None,
        "department_short_name": book.department.short_name if book.department else None,
        "accent_color": book.department.accent_color if book.department else "#064E3B",
        "semester": book.semester,
        "subject": book.subject,
        "description": book.description,
        "cover_image_url": book.cover_image_url,
        "shelf_number": book.shelf_number,
        "metadata_verified": book.metadata_verified,
        "total_copies": book.total_copies,
        "available_copies": book.available_copies,
        "availability_status": "available" if book.available_copies > 0 else "unavailable",
        "conditions": conditions or ["Good"],
        "is_saved": (book.id in saved_book_ids) if saved_book_ids is not None else False,
        "is_demo": book.is_demo,
        "created_at": book.created_at.isoformat() if book.created_at else None,
    }
    if include_copies:
        data["copies"] = [
            {
                "id": c.id,
                "copy_code": c.copy_code,
                "condition": c.condition,
                "status": c.status,
                "notes": c.notes,
            }
            for c in book.copies
        ]
    return data


@router.get("/departments")
def list_departments(db: Session = Depends(get_db)):
    depts = db.query(Department).order_by(Department.id.asc()).all()
    result = []
    for d in depts:
        book_count = db.query(Book).filter(Book.department_id == d.id).count()
        avail_count = db.query(Book).filter(Book.department_id == d.id, Book.available_copies > 0).count()
        result.append(
            {
                "id": d.id,
                "code": d.code,
                "name": d.name,
                "short_name": d.short_name,
                "description": d.description,
                "subjects": json.loads(d.subjects_json or "[]"),
                "accent_color": d.accent_color,
                "book_count": book_count,
                "available_book_count": avail_count,
            }
        )
    return result


@router.get("/books")
def list_books(
    search: Optional[str] = Query(default=None),
    department_id: Optional[int] = Query(default=None),
    semester: Optional[int] = Query(default=None),
    subject: Optional[str] = Query(default=None),
    author: Optional[str] = Query(default=None),
    publisher: Optional[str] = Query(default=None),
    edition: Optional[str] = Query(default=None),
    availability: Optional[str] = Query(default=None),  # available, unavailable
    condition: Optional[str] = Query(default=None),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    query = db.query(Book)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Book.title.ilike(term),
                Book.author.ilike(term),
                Book.isbn.ilike(term),
                Book.subject.ilike(term),
            )
        )
    if department_id:
        query = query.filter(Book.department_id == department_id)
    if semester:
        query = query.filter(Book.semester == semester)
    if subject and subject.strip():
        query = query.filter(Book.subject.ilike(f"%{subject.strip()}%"))
    if author and author.strip():
        query = query.filter(Book.author.ilike(f"%{author.strip()}%"))
    if publisher and publisher.strip():
        query = query.filter(Book.publisher.ilike(f"%{publisher.strip()}%"))
    if edition and edition.strip():
        query = query.filter(Book.edition.ilike(f"%{edition.strip()}%"))
    if availability == "available":
        query = query.filter(Book.available_copies > 0)
    elif availability == "unavailable":
        query = query.filter(Book.available_copies == 0)

    books = query.order_by(Book.department_id.asc(), Book.semester.asc(), Book.title.asc()).all()

    if condition and condition.strip():
        cond_lower = condition.strip().lower()
        books = [
            b for b in books if any(c.condition.lower() == cond_lower and c.status != "lost" for c in b.copies)
        ]

    saved_ids: set[int] = set()
    if current_user and current_user.role == "student" and current_user.student_profile:
        saved_ids = {s.book_id for s in current_user.student_profile.saved_books}

    return [_serialize_book(b, saved_book_ids=saved_ids, include_copies=False) for b in books]


@router.get("/books/{book_id}")
def get_book_detail(
    book_id: int,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    saved_ids: set[int] = set()
    active_tx_status = None
    if current_user and current_user.role == "student" and current_user.student_profile:
        st = current_user.student_profile
        saved_ids = {s.book_id for s in st.saved_books}
        active_tx = (
            db.query(BorrowTransaction)
            .filter(
                BorrowTransaction.student_id == st.id,
                BorrowTransaction.book_id == book.id,
                BorrowTransaction.status.in_(["pending", "approved", "issued"]),
            )
            .first()
        )
        if active_tx:
            active_tx_status = active_tx.status

    data = _serialize_book(book, saved_book_ids=saved_ids, include_copies=True)
    data["student_active_status"] = active_tx_status
    return data


@router.post("/books/{book_id}/save")
def toggle_save_book(
    book_id: int,
    student: Student = Depends(get_current_student),
    db: Session = Depends(get_db),
):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    existing = db.query(SavedBook).filter(SavedBook.student_id == student.id, SavedBook.book_id == book_id).first()
    if existing:
        db.delete(existing)
        db.commit()
        return {"saved": False, "message": "Removed from saved books."}
    db.add(SavedBook(student_id=student.id, book_id=book_id))
    db.commit()
    return {"saved": True, "message": "Added to saved books."}


@router.get("/saved-books")
def list_saved_books(student: Student = Depends(get_current_student), db: Session = Depends(get_db)):
    saved = db.query(SavedBook).filter(SavedBook.student_id == student.id).order_by(SavedBook.created_at.desc()).all()
    saved_ids = {s.book_id for s in saved}
    return [_serialize_book(s.book, saved_book_ids=saved_ids) for s in saved if s.book]


@router.post("/books", status_code=status.HTTP_201_CREATED)
def create_book(
    payload: BookCreate,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=400, detail="Department not found.")

    book = Book(
        title=payload.title.strip(),
        author=payload.author.strip(),
        isbn=payload.isbn.strip() if payload.isbn else None,
        publisher=payload.publisher.strip() if payload.publisher else None,
        edition=payload.edition.strip() if payload.edition else None,
        publication_year=payload.publication_year,
        department_id=dept.id,
        semester=payload.semester,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        cover_image_url=payload.cover_image_url.strip() if payload.cover_image_url else None,
        shelf_number=payload.shelf_number.strip(),
        metadata_verified=payload.metadata_verified or bool(payload.isbn and payload.publisher and payload.publication_year),
        total_copies=payload.initial_copies,
        available_copies=payload.initial_copies,
        is_demo=False,
    )
    db.add(book)
    db.flush()

    for idx in range(1, payload.initial_copies + 1):
        db.add(
            BookCopy(
                book_id=book.id,
                copy_code=f"{dept.code}-{book.id:03d}-C{idx}",
                condition=payload.initial_condition,
                status="available",
            )
        )
    log_audit(db, librarian.id, "book_created", "book", book.id, {"title": book.title, "copies": payload.initial_copies})
    db.commit()
    db.refresh(book)
    return _serialize_book(book, include_copies=True)


@router.put("/books/{book_id}")
def update_book(
    book_id: int,
    payload: BookUpdate,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    update_data = payload.model_dump(exclude_unset=True)
    if "department_id" in update_data:
        dept = db.query(Department).filter(Department.id == update_data["department_id"]).first()
        if not dept:
            raise HTTPException(status_code=400, detail="Department not found.")

    for field, val in update_data.items():
        if isinstance(val, str):
            val = val.strip() or None if field in {"isbn", "publisher", "edition", "cover_image_url"} else val.strip()
        setattr(book, field, val)

    log_audit(db, librarian.id, "book_updated", "book", book.id, {"fields": list(update_data.keys())})
    db.commit()
    db.refresh(book)
    return _serialize_book(book, include_copies=True)


@router.post("/books/{book_id}/copies", status_code=status.HTTP_201_CREATED)
def add_book_copy(
    book_id: int,
    payload: BookCopyCreate,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    if db.query(BookCopy).filter(BookCopy.copy_code == payload.copy_code.strip()).first():
        raise HTTPException(status_code=400, detail="Copy code already exists.")

    copy = BookCopy(
        book_id=book.id,
        copy_code=payload.copy_code.strip(),
        condition=payload.condition,
        status="available",
        notes=payload.notes,
    )
    db.add(copy)
    book.total_copies += 1
    book.available_copies += 1
    log_audit(db, librarian.id, "book_copy_added", "book", book.id, {"copy_code": copy.copy_code})
    db.commit()
    db.refresh(book)
    return _serialize_book(book, include_copies=True)


@router.delete("/books/{book_id}")
def delete_book(
    book_id: int,
    librarian: User = Depends(require_roles("librarian", "admin")),
    db: Session = Depends(get_db),
):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")

    active_txs = (
        db.query(BorrowTransaction)
        .filter(BorrowTransaction.book_id == book.id, BorrowTransaction.status.in_(["pending", "approved", "issued"]))
        .count()
    )
    if active_txs > 0:
        raise HTTPException(
            status_code=400,
            detail="Cannot remove a book with active or pending borrow transactions.",
        )

    title = book.title
    db.delete(book)
    log_audit(db, librarian.id, "book_deleted", "book", book_id, {"title": title})
    db.commit()
    return {"message": f"Book '{title}' removed from catalogue."}
