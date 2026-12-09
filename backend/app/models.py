from datetime import date, datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="student", index=True)  # student, librarian, admin
    full_name = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_demo = Column(Boolean, default=False, nullable=False)
    reset_token = Column(String(128), nullable=True)
    reset_token_expires_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    student_profile = relationship("Student", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(150), unique=True, nullable=False)
    short_name = Column(String(50), nullable=False)
    description = Column(Text, nullable=True)
    subjects_json = Column(Text, nullable=False, default="[]")
    accent_color = Column(String(32), nullable=False, default="#064E3B")
    created_at = Column(DateTime, default=utcnow, nullable=False)

    books = relationship("Book", back_populates="department")
    students = relationship("Student", back_populates="department")


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    usn = Column(String(40), unique=True, nullable=False, index=True)
    mobile_number = Column(String(20), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False, index=True)
    semester = Column(Integer, nullable=False, default=1)
    borrowing_limit = Column(Integer, nullable=False, default=4)
    is_restricted = Column(Boolean, default=False, nullable=False)
    restriction_reason = Column(Text, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    user = relationship("User", back_populates="student_profile")
    department = relationship("Department", back_populates="students")
    transactions = relationship("BorrowTransaction", back_populates="student")
    fines = relationship("FineRecord", back_populates="student")
    saved_books = relationship("SavedBook", back_populates="student", cascade="all, delete-orphan")
    donations = relationship("Donation", back_populates="donor_student")
    exchange_requests = relationship("ExchangeRequest", back_populates="requester_student")


class Book(Base):
    __tablename__ = "books"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(300), nullable=False, index=True)
    author = Column(String(300), nullable=False, index=True)
    isbn = Column(String(40), nullable=True, index=True)
    publisher = Column(String(200), nullable=True)
    edition = Column(String(60), nullable=True)
    publication_year = Column(Integer, nullable=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False, index=True)
    semester = Column(Integer, nullable=False, default=1, index=True)
    subject = Column(String(150), nullable=False, index=True)
    description = Column(Text, nullable=False)
    cover_image_url = Column(String(500), nullable=True)
    shelf_number = Column(String(50), nullable=False)
    metadata_verified = Column(Boolean, default=False, nullable=False)
    total_copies = Column(Integer, nullable=False, default=0)
    available_copies = Column(Integer, nullable=False, default=0)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    department = relationship("Department", back_populates="books")
    copies = relationship("BookCopy", back_populates="book", cascade="all, delete-orphan")
    transactions = relationship("BorrowTransaction", back_populates="book")


class BookCopy(Base):
    __tablename__ = "book_copies"

    id = Column(Integer, primary_key=True, index=True)
    book_id = Column(Integer, ForeignKey("books.id", ondelete="CASCADE"), nullable=False, index=True)
    copy_code = Column(String(60), unique=True, nullable=False, index=True)
    condition = Column(String(32), nullable=False, default="Good")  # New, Good, Fair, Damaged, Lost
    status = Column(String(32), nullable=False, default="available", index=True)  # available, reserved, borrowed, damaged, lost
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    book = relationship("Book", back_populates="copies")
    transactions = relationship("BorrowTransaction", back_populates="copy")


class BorrowTransaction(Base):
    __tablename__ = "borrow_transactions"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    book_id = Column(Integer, ForeignKey("books.id"), nullable=False, index=True)
    copy_id = Column(Integer, ForeignKey("book_copies.id"), nullable=True, index=True)
    status = Column(String(32), nullable=False, default="pending", index=True)  # pending, approved, issued, returned, rejected, cancelled
    requested_at = Column(DateTime, default=utcnow, nullable=False)
    approved_at = Column(DateTime, nullable=True)
    approved_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    issue_date = Column(DateTime, nullable=True)
    due_date = Column(DateTime, nullable=True, index=True)
    return_date = Column(DateTime, nullable=True)
    borrowing_period_days = Column(Integer, nullable=False, default=14)
    daily_fine_rate = Column(Float, nullable=False, default=10.0)
    last_fine_calculated_date = Column(Date, nullable=True)
    current_fine_amount = Column(Float, nullable=False, default=0.0)
    rejection_reason = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)

    student = relationship("Student", back_populates="transactions")
    book = relationship("Book", back_populates="transactions")
    copy = relationship("BookCopy", back_populates="transactions")
    return_record = relationship("ReturnRecord", back_populates="transaction", uselist=False)
    fine_record = relationship("FineRecord", back_populates="transaction", uselist=False)


class ReturnRecord(Base):
    __tablename__ = "return_records"

    id = Column(Integer, primary_key=True, index=True)
    transaction_id = Column(Integer, ForeignKey("borrow_transactions.id"), unique=True, nullable=False)
    copy_id = Column(Integer, ForeignKey("book_copies.id"), nullable=False)
    returned_by_student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    processed_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    actual_return_date = Column(DateTime, default=utcnow, nullable=False)
    condition_on_return = Column(String(32), nullable=False, default="Good")  # Good, Damaged, Lost
    final_fine_amount = Column(Float, nullable=False, default=0.0)
    resolution_status = Column(String(40), nullable=False, default="resolved")  # resolved, pending_damage_review, pending_loss_settlement
    resolution_notes = Column(Text, nullable=True)
    receipt_number = Column(String(60), unique=True, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    transaction = relationship("BorrowTransaction", back_populates="return_record")


class FineRecord(Base):
    __tablename__ = "fine_records"

    id = Column(Integer, primary_key=True, index=True)
    transaction_id = Column(Integer, ForeignKey("borrow_transactions.id"), unique=True, nullable=False)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False, default=0.0)
    paid_amount = Column(Float, nullable=False, default=0.0)
    waived_amount = Column(Float, nullable=False, default=0.0)
    status = Column(String(32), nullable=False, default="unpaid", index=True)  # unpaid, partial, paid, waived
    overdue_days = Column(Integer, nullable=False, default=0)
    daily_rate = Column(Float, nullable=False, default=10.0)
    last_accrued_date = Column(Date, nullable=True)
    waive_reason = Column(Text, nullable=True)
    adjusted_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    transaction = relationship("BorrowTransaction", back_populates="fine_record")
    student = relationship("Student", back_populates="fines")
    payments = relationship("PaymentRecord", back_populates="fine", cascade="all, delete-orphan")
    accrual_logs = relationship("FineAccrualLog", back_populates="fine", cascade="all, delete-orphan")


class FineAccrualLog(Base):
    __tablename__ = "fine_accrual_logs"
    __table_args__ = (UniqueConstraint("fine_id", "accrual_date", name="uq_fine_accrual_day"),)

    id = Column(Integer, primary_key=True, index=True)
    fine_id = Column(Integer, ForeignKey("fine_records.id", ondelete="CASCADE"), nullable=False, index=True)
    accrual_date = Column(Date, nullable=False)
    amount = Column(Float, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    fine = relationship("FineRecord", back_populates="accrual_logs")


class PaymentRecord(Base):
    __tablename__ = "payment_records"

    id = Column(Integer, primary_key=True, index=True)
    fine_id = Column(Integer, ForeignKey("fine_records.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    amount = Column(Float, nullable=False)
    payment_method = Column(String(40), nullable=False, default="Cash")  # Cash, UPI, Card, Portal
    reference_number = Column(String(80), nullable=False)
    recorded_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    notes = Column(Text, nullable=True)
    paid_at = Column(DateTime, default=utcnow, nullable=False)

    fine = relationship("FineRecord", back_populates="payments")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = Column(String(50), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    channel = Column(String(32), nullable=False, default="in_app")  # in_app, email, sms
    delivery_status = Column(String(32), nullable=False, default="delivered")  # delivered, simulated, skipped_unconfigured, failed
    delivery_detail = Column(Text, nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    related_entity_type = Column(String(50), nullable=True)
    related_entity_id = Column(Integer, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    user = relationship("User", back_populates="notifications")


class ReminderDispatchLog(Base):
    __tablename__ = "reminder_dispatch_logs"
    __table_args__ = (UniqueConstraint("transaction_id", "milestone_key", name="uq_tx_reminder_milestone"),)

    id = Column(Integer, primary_key=True, index=True)
    transaction_id = Column(Integer, ForeignKey("borrow_transactions.id", ondelete="CASCADE"), nullable=False, index=True)
    milestone_key = Column(String(64), nullable=False)  # issued, due_in_2_days, due_today, overdue_day_1, overdue_2026-12-10
    dispatched_date = Column(Date, default=date.today, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class SavedBook(Base):
    __tablename__ = "saved_books"
    __table_args__ = (UniqueConstraint("student_id", "book_id", name="uq_student_saved_book"),)

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False)
    book_id = Column(Integer, ForeignKey("books.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)

    student = relationship("Student", back_populates="saved_books")
    book = relationship("Book")


class Donation(Base):
    __tablename__ = "donations"

    id = Column(Integer, primary_key=True, index=True)
    donor_student_id = Column(Integer, ForeignKey("students.id"), nullable=True, index=True)
    donor_name = Column(String(150), nullable=False)
    donor_email = Column(String(255), nullable=False)
    donor_mobile = Column(String(20), nullable=False)
    title = Column(String(300), nullable=False)
    author = Column(String(300), nullable=False)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    subject = Column(String(150), nullable=False)
    edition = Column(String(60), nullable=True)
    condition = Column(String(32), nullable=False, default="Good")
    photo_url = Column(Text, nullable=True)
    is_available_for_exchange = Column(Boolean, default=True, nullable=False)
    status = Column(String(32), nullable=False, default="pending", index=True)  # pending, approved, rejected, added_to_inventory
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    review_notes = Column(Text, nullable=True)
    linked_book_id = Column(Integer, ForeignKey("books.id"), nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    reviewed_at = Column(DateTime, nullable=True)

    donor_student = relationship("Student", back_populates="donations")
    department = relationship("Department")
    exchange_requests = relationship("ExchangeRequest", back_populates="target_donation", cascade="all, delete-orphan")


class ExchangeRequest(Base):
    __tablename__ = "exchange_requests"

    id = Column(Integer, primary_key=True, index=True)
    requester_student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    target_donation_id = Column(Integer, ForeignKey("donations.id", ondelete="CASCADE"), nullable=False, index=True)
    offered_book_title = Column(String(300), nullable=False)
    offered_book_author = Column(String(300), nullable=False)
    offered_book_edition = Column(String(60), nullable=True)
    offered_book_condition = Column(String(32), nullable=False, default="Good")
    message = Column(Text, nullable=True)
    status = Column(String(32), nullable=False, default="pending", index=True)  # pending, approved, rejected, completed
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    review_notes = Column(Text, nullable=True)
    is_demo = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=utcnow, nullable=False)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    requester_student = relationship("Student", back_populates="exchange_requests")
    target_donation = relationship("Donation", back_populates="exchange_requests")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    action = Column(String(100), nullable=False, index=True)
    entity_type = Column(String(60), nullable=False)
    entity_id = Column(Integer, nullable=True)
    details_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow, nullable=False)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key = Column(String(100), primary_key=True)
    value = Column(Text, nullable=False)
    description = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow, nullable=False)
