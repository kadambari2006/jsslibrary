from datetime import datetime, timedelta, timezone
import secrets
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Department, Student, User
from app.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    StudentRegisterRequest,
)
from app.services.auth_service import (
    create_access_token,
    get_current_user,
    hash_password,
    serialize_user,
    verify_password,
)
from app.services.notification_service import create_notification
from app.services.settings_service import get_int_setting, log_audit

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_student(payload: StudentRegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    usn = payload.usn.strip().upper()

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="An account with this college email already exists.")
    if db.query(Student).filter(Student.usn == usn).first():
        raise HTTPException(status_code=400, detail="A student with this USN / Registration number already exists.")

    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=400, detail="Selected department does not exist.")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        role="student",
        full_name=payload.full_name.strip(),
        is_demo=False,
    )
    db.add(user)
    db.flush()

    default_limit = get_int_setting(db, "default_borrowing_limit", 4)
    student = Student(
        user_id=user.id,
        usn=usn,
        mobile_number=payload.mobile_number.strip(),
        department_id=dept.id,
        semester=payload.semester,
        borrowing_limit=default_limit,
        is_demo=False,
    )
    db.add(student)
    db.flush()

    create_notification(
        db=db,
        user_id=user.id,
        notif_type="welcome",
        title="Welcome to BookBridge!",
        message=f"Welcome {user.full_name} ({usn}). Your {dept.short_name} Semester {payload.semester} library account is active.",
        dispatch_external=False,
    )
    log_audit(db, user.id, "student_registered", "student", student.id, {"usn": usn, "dept": dept.code})
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user, db)}


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account has been deactivated.")

    log_audit(db, user.id, "user_login", "user", user.id)
    db.commit()
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": serialize_user(user, db)}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user:
        return {
            "message": "If an account exists for that email, password reset instructions have been generated.",
            "simulator_reset_token": None,
        }

    token = secrets.token_hex(4).upper()
    user.reset_token = token
    user.reset_token_expires_at = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=30)
    create_notification(
        db=db,
        user_id=user.id,
        notif_type="password_reset",
        title="Password Reset Code",
        message=f"Use verification code {token} within 30 minutes to reset your BookBridge password.",
    )
    db.commit()
    return {
        "message": "Reset code generated and logged in Notification Simulator (external email not sent unless SMTP is configured).",
        "simulator_reset_token": token if user.is_demo else token,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if (
        not user
        or not user.reset_token
        or user.reset_token != payload.reset_token.strip().upper()
        or not user.reset_token_expires_at
        or user.reset_token_expires_at < now
    ):
        raise HTTPException(status_code=400, detail="Invalid or expired password reset code.")

    user.password_hash = hash_password(payload.new_password)
    user.reset_token = None
    user.reset_token_expires_at = None
    log_audit(db, user.id, "password_reset_completed", "user", user.id)
    db.commit()
    return {"message": "Password reset successfully. You may now log in."}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return serialize_user(current_user, db)
