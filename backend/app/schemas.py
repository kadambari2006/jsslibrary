from datetime import date, datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class StudentRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    usn: str = Field(..., min_length=3, max_length=40)
    email: str = Field(..., min_length=5, max_length=255)
    mobile_number: str = Field(..., min_length=8, max_length=20)
    department_id: int
    semester: int = Field(..., ge=1, le=8)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    email: str
    reset_token: str
    new_password: str = Field(..., min_length=6, max_length=128)


class BookCopyCreate(BaseModel):
    copy_code: str = Field(..., min_length=2, max_length=60)
    condition: str = "Good"
    notes: Optional[str] = None


class BookCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    author: str = Field(..., min_length=1, max_length=300)
    isbn: Optional[str] = None
    publisher: Optional[str] = None
    edition: Optional[str] = None
    publication_year: Optional[int] = Field(default=None, ge=1800, le=2100)
    department_id: int
    semester: int = Field(..., ge=1, le=8)
    subject: str = Field(..., min_length=1, max_length=150)
    description: str = Field(..., min_length=1)
    cover_image_url: Optional[str] = None
    shelf_number: str = Field(..., min_length=1, max_length=50)
    metadata_verified: bool = False
    initial_copies: int = Field(default=1, ge=0, le=50)
    initial_condition: str = "Good"


class BookUpdate(BaseModel):
    title: Optional[str] = None
    author: Optional[str] = None
    isbn: Optional[str] = None
    publisher: Optional[str] = None
    edition: Optional[str] = None
    publication_year: Optional[int] = Field(default=None, ge=1800, le=2100)
    department_id: Optional[int] = None
    semester: Optional[int] = Field(default=None, ge=1, le=8)
    subject: Optional[str] = None
    description: Optional[str] = None
    cover_image_url: Optional[str] = None
    shelf_number: Optional[str] = None
    metadata_verified: Optional[bool] = None


class DepartmentCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=20)
    name: str = Field(..., min_length=3, max_length=150)
    short_name: str = Field(..., min_length=2, max_length=50)
    description: Optional[str] = None
    subjects: List[str] = []
    accent_color: str = "#064E3B"


class DepartmentUpdate(BaseModel):
    name: Optional[str] = None
    short_name: Optional[str] = None
    description: Optional[str] = None
    subjects: Optional[List[str]] = None
    accent_color: Optional[str] = None


class BorrowRequestCreate(BaseModel):
    book_id: int
    notes: Optional[str] = None


class IssueBorrowRequest(BaseModel):
    borrowing_period_days: Optional[int] = Field(default=None, ge=1, le=90)
    copy_id: Optional[int] = None
    notes: Optional[str] = None


class RejectBorrowRequest(BaseModel):
    reason: str = Field(..., min_length=3)


class ReturnBookRequest(BaseModel):
    condition_on_return: str = "Good"  # Good, Damaged, Lost
    resolution_notes: Optional[str] = None


class ResolveReturnRequest(BaseModel):
    resolution_status: str = "resolved"
    resolution_notes: str = Field(..., min_length=2)


class FinePaymentRequest(BaseModel):
    amount: float = Field(..., gt=0)
    payment_method: str = "Cash"
    reference_number: Optional[str] = None
    notes: Optional[str] = None


class FineWaiveRequest(BaseModel):
    waive_amount: float = Field(..., ge=0)
    reason: str = Field(..., min_length=3)


class DonationCreate(BaseModel):
    donor_name: Optional[str] = None
    donor_email: Optional[str] = None
    donor_mobile: Optional[str] = None
    title: str = Field(..., min_length=1, max_length=300)
    author: str = Field(..., min_length=1, max_length=300)
    department_id: int
    subject: str = Field(..., min_length=1, max_length=150)
    edition: Optional[str] = None
    condition: str = "Good"
    photo_url: Optional[str] = None
    is_available_for_exchange: bool = True


class DonationReviewRequest(BaseModel):
    action: str  # approve, reject, add_to_inventory
    review_notes: Optional[str] = None
    semester: int = Field(default=3, ge=1, le=8)
    shelf_number: Optional[str] = None
    description: Optional[str] = None


class ExchangeRequestCreate(BaseModel):
    target_donation_id: int
    offered_book_title: str = Field(..., min_length=1, max_length=300)
    offered_book_author: str = Field(..., min_length=1, max_length=300)
    offered_book_edition: Optional[str] = None
    offered_book_condition: str = "Good"
    message: Optional[str] = None


class ExchangeReviewRequest(BaseModel):
    status: str  # approved, rejected, completed
    review_notes: Optional[str] = None


class StudentUpdateAdmin(BaseModel):
    semester: Optional[int] = Field(default=None, ge=1, le=8)
    borrowing_limit: Optional[int] = Field(default=None, ge=1, le=10)
    is_restricted: Optional[bool] = None
    restriction_reason: Optional[str] = None


class SettingsUpdateRequest(BaseModel):
    default_borrowing_days: Optional[int] = Field(default=None, ge=1, le=90)
    daily_fine_rate: Optional[float] = Field(default=None, ge=0, le=500)
    default_borrowing_limit: Optional[int] = Field(default=None, ge=1, le=15)
    email_enabled: Optional[bool] = None
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    smtp_user: Optional[str] = None
    smtp_from: Optional[str] = None
    sms_enabled: Optional[bool] = None
    sms_provider_url: Optional[str] = None
    sms_sender_id: Optional[str] = None
