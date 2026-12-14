from datetime import datetime, timedelta, timezone
import os
import tempfile
import pytest
from fastapi.testclient import TestClient

# Isolate test database before importing app
TEST_DB = os.path.join(tempfile.gettempdir(), "bookbridge_test.db")
if os.path.exists(TEST_DB):
    os.remove(TEST_DB)
os.environ["BOOKBRIDGE_DB_PATH"] = TEST_DB

from app.main import app  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import Book, BorrowTransaction, FineRecord, Notification  # noqa: E402
from app.services.fine_scheduler_service import run_daily_reminder_and_fine_job  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login(client, email, password):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_seeded_catalogue_and_departments(client):
    depts = client.get("/api/departments").json()
    assert len(depts) == 10
    books = client.get("/api/books").json()
    assert len(books) >= 40
    # Verify no invented ISBNs, years, or editions on seeded starter entries, and local cover paths are set
    seeded = [b for b in books if b["is_demo"]]
    assert all(b["isbn"] is None for b in seeded)
    assert all(b["publication_year"] is None for b in seeded)
    assert all(b["edition"] is None for b in seeded)
    assert all(b["cover_image_url"] and b["cover_image_url"].startswith("/covers/") for b in seeded)


def test_student_registration_login_and_rbac(client):
    depts = client.get("/api/departments").json()
    cse_id = next(d["id"] for d in depts if d["code"] == "CSE")

    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Priya Menon",
            "usn": "1JS25CS099",
            "email": "priya.menon@bookbridge.edu",
            "mobile_number": "+919800012345",
            "department_id": cse_id,
            "semester": 3,
            "password": "mypassword123",
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]

    # Student cannot access admin dashboard or all transactions
    assert client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {token}"}).status_code == 403
    assert client.get("/api/borrow/transactions", headers={"Authorization": f"Bearer {token}"}).status_code == 403


def test_search_availability_and_borrow_lifecycle(client):
    student_token = _login(client, "priya.menon@bookbridge.edu", "mypassword123")
    lib_token = _login(client, "librarian@bookbridge.edu", "librarian123")

    # Search for Electrical Technology (has 4 available copies)
    books = client.get("/api/books", params={"search": "Electrical Technology"}).json()
    assert len(books) == 1
    book = books[0]
    assert book["available_copies"] > 0

    # Student requests borrow
    req = client.post(
        "/api/borrow/request",
        json={"book_id": book["id"], "notes": "Sem 3 exam prep"},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert req.status_code == 201, req.text
    tx = req.json()
    assert tx["status"] == "pending"

    # Duplicate active borrow of same book prevented
    dup = client.post(
        "/api/borrow/request",
        json={"book_id": book["id"]},
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert dup.status_code == 400

    # Librarian approves and issues
    app_resp = client.post(f"/api/borrow/{tx['id']}/approve", headers={"Authorization": f"Bearer {lib_token}"})
    assert app_resp.status_code == 200
    assert app_resp.json()["status"] == "approved"

    issue_resp = client.post(f"/api/borrow/{tx['id']}/issue", json={}, headers={"Authorization": f"Bearer {lib_token}"})
    assert issue_resp.status_code == 200
    issued_tx = issue_resp.json()
    assert issued_tx["status"] == "issued"

    # Verify automatic 14-day due date
    issue_dt = datetime.fromisoformat(issued_tx["issue_date"])
    due_dt = datetime.fromisoformat(issued_tx["due_date"])
    assert (due_dt.date() - issue_dt.date()).days == 14

    # Verify issue confirmation notification was created
    notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {student_token}"}).json()
    assert any("successfully collected Electrical Technology" in n["message"] and "Late return fine: ₹10 per day" in n["message"] for n in notifs["items"])


def test_fine_calculation_no_double_charge_and_stop_on_return(client):
    student_token = _login(client, "priya.menon@bookbridge.edu", "mypassword123")
    lib_token = _login(client, "librarian@bookbridge.edu", "librarian123")

    # Find Priya's issued Electrical Technology transaction
    txs = client.get("/api/borrow/my-transactions", headers={"Authorization": f"Bearer {student_token}"}).json()
    tx_id = next(t["id"] for t in txs if t["status"] == "issued" and t["book"]["title"] == "Electrical Technology")

    db = SessionLocal()
    try:
        tx = db.query(BorrowTransaction).filter(BorrowTransaction.id == tx_id).first()
        now = datetime.now(timezone.utc).replace(tzinfo=None)

        # Case A: Before due date (due in 2 days) -> 0 fine, sends 2-day reminder once
        tx.due_date = now + timedelta(days=2)
        db.commit()
        stats = run_daily_reminder_and_fine_job(db, reference_date=now.date())
        assert stats["newly_accrued_days"] == 0
        db.refresh(tx)
        assert tx.current_fine_amount == 0.0

        # Case B: Overdue by 5 calendar days -> ₹50
        tx.due_date = now - timedelta(days=5)
        db.commit()
        run_daily_reminder_and_fine_job(db, reference_date=now.date())
        db.refresh(tx)
        assert tx.current_fine_amount == 50.0

        # Running scheduler again on the SAME day must NOT double-charge!
        stats2 = run_daily_reminder_and_fine_job(db, reference_date=now.date())
        db.refresh(tx)
        assert tx.current_fine_amount == 50.0
    finally:
        db.close()

    # Return book -> stops fine calculation and creates receipt
    ret = client.post(
        f"/api/borrow/{tx_id}/return",
        json={"condition_on_return": "Good"},
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert ret.status_code == 200, ret.text
    assert ret.json()["return_record"]["final_fine_amount"] == 50.0

    # Pay ₹30 and waive ₹20 with reason
    fines = client.get("/api/fines/my", headers={"Authorization": f"Bearer {student_token}"}).json()
    target_fine = next(f for f in fines if f["transaction_id"] == tx_id)

    pay = client.post(
        f"/api/fines/{target_fine['id']}/pay",
        json={"amount": 30.0, "payment_method": "UPI"},
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert pay.status_code == 200
    assert pay.json()["status"] == "partial"
    assert pay.json()["remaining_amount"] == 20.0

    waive = client.post(
        f"/api/fines/{target_fine['id']}/waive",
        json={"waive_amount": 20.0, "reason": "Medical leave approved by HOD"},
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert waive.status_code == 200
    assert waive.json()["status"] in {"paid", "partial", "waived"}
    assert waive.json()["remaining_amount"] == 0.0


def test_atomic_single_copy_prevents_double_borrow(client):
    lib_token = _login(client, "librarian@bookbridge.edu", "librarian123")
    s1_token = _login(client, "tanvi.kapoor@bookbridge.edu", "student123")
    s2_token = _login(client, "harshith.kumar@bookbridge.edu", "student123")
    depts = client.get("/api/departments").json()
    cse_id = next(d["id"] for d in depts if d["code"] == "CSE")

    # Librarian creates a book with exactly 1 copy
    bk = client.post(
        "/api/books",
        json={
            "title": "Rare Single Copy Compiler Book",
            "author": "Aho, Lam, Sethi, Ullman",
            "isbn": "9780321486813",
            "publisher": "Pearson",
            "edition": "2nd Edition",
            "publication_year": 2006,
            "department_id": cse_id,
            "semester": 6,
            "subject": "Compiler Design",
            "description": "Classic dragon book.",
            "shelf_number": "CSE-COMP-1",
            "metadata_verified": True,
            "initial_copies": 1,
        },
        headers={"Authorization": f"Bearer {lib_token}"},
    ).json()

    r1 = client.post("/api/borrow/request", json={"book_id": bk["id"]}, headers={"Authorization": f"Bearer {s1_token}"})
    assert r1.status_code == 201
    r2 = client.post("/api/borrow/request", json={"book_id": bk["id"]}, headers={"Authorization": f"Bearer {s2_token}"})
    assert r2.status_code == 409


def test_donations_exchanges_and_demo_simulator(client):
    student_token = _login(client, "tanvi.kapoor@bookbridge.edu", "student123")
    lib_token = _login(client, "librarian@bookbridge.edu", "librarian123")
    depts = client.get("/api/departments").json()
    fye_id = next(d["id"] for d in depts if d["code"] == "FYE")

    # Submit donation -> must stay pending and NOT appear in public approved donations yet
    don = client.post(
        "/api/donations",
        json={
            "title": "Unverified Donated Physics Book",
            "author": "Halliday Resnick",
            "department_id": fye_id,
            "subject": "Engineering Physics",
            "edition": "10th",
            "condition": "Good",
        },
        headers={"Authorization": f"Bearer {student_token}"},
    )
    assert don.status_code == 201
    don_id = don.json()["id"]
    assert don.json()["status"] == "pending"

    public_dons = client.get("/api/donations").json()
    assert all(d["id"] != don_id for d in public_dons)

    # Librarian verifies and approves
    rev = client.post(
        f"/api/donations/{don_id}/review",
        json={"action": "approve", "review_notes": "Clean copy"},
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "approved"

    # Demo simulation actions work and update DB
    for act in ["issue_book", "send_reminder", "advance_overdue", "calculate_fines", "return_book", "process_donation"]:
        sim = client.post(f"/api/demo/simulate/{act}", headers={"Authorization": f"Bearer {lib_token}"})
        assert sim.status_code == 200, f"{act} failed: {sim.text}"

    # CSV export works
    csv_resp = client.get("/api/admin/reports/export", params={"report_type": "books"}, headers={"Authorization": f"Bearer {lib_token}"})
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]


def test_damaged_return_restriction_and_bibliographic_verification(client):
    lib_token = _login(client, "librarian@bookbridge.edu", "librarian123")
    overdue_stud_token = _login(client, "rohan.kulkarni@bookbridge.edu", "student123")
    stud_token = _login(client, "shruti.mishra@bookbridge.edu", "student123")

    # Search by department & semester
    depts = client.get("/api/departments").json()
    me_id = next(d["id"] for d in depts if d["code"] == "ME")
    me_books = client.get("/api/books", params={"department_id": me_id, "semester": 4}).json()
    assert len(me_books) >= 2

    # Librarian verifies bibliographic info on a book
    target_book = me_books[0]
    upd = client.put(
        f"/api/books/{target_book['id']}",
        json={
            "isbn": "9789352601234",
            "publisher": "McGraw Hill",
            "edition": "4th Edition",
            "publication_year": 2019,
            "metadata_verified": True,
        },
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert upd.status_code == 200
    assert upd.json()["metadata_verified"] is True

    # Student with unpaid fine / overdue book is blocked from borrowing
    blocked = client.post("/api/borrow/request", json={"book_id": target_book["id"]}, headers={"Authorization": f"Bearer {overdue_stud_token}"})
    assert blocked.status_code == 400

    # Clean student borrows and returns book in Damaged condition -> triggers resolution workflow
    req = client.post("/api/borrow/request", json={"book_id": target_book["id"]}, headers={"Authorization": f"Bearer {stud_token}"})
    assert req.status_code == 201, req.text
    tx_id = req.json()["id"]
    client.post(f"/api/borrow/{tx_id}/issue", json={}, headers={"Authorization": f"Bearer {lib_token}"})

    ret = client.post(
        f"/api/borrow/{tx_id}/return",
        json={"condition_on_return": "Damaged", "resolution_notes": "Torn cover"},
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert ret.status_code == 200
    assert ret.json()["return_record"]["resolution_status"] == "pending_damage_review"

    unresolved = client.get("/api/returns/unresolved", headers={"Authorization": f"Bearer {lib_token}"}).json()
    assert any(r["transaction_id"] == tx_id for r in unresolved)

    ret_id = ret.json()["return_record"]["id"]
    res = client.post(
        f"/api/returns/{ret_id}/resolve",
        json={"resolution_status": "repaired_restored", "resolution_notes": "Rebound and restored"},
        headers={"Authorization": f"Bearer {lib_token}"},
    )
    assert res.status_code == 200
    assert res.json()["resolution_status"] == "resolved"

