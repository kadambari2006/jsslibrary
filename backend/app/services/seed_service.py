import json
import re
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.models import (
    Book,
    BookCopy,
    BorrowTransaction,
    Department,
    Donation,
    ExchangeRequest,
    FineRecord,
    PaymentRecord,
    ReturnRecord,
    SavedBook,
    Student,
    User,
)
from app.services.auth_service import hash_password
from app.services.fine_scheduler_service import (
    build_issue_confirmation_message,
    run_daily_reminder_and_fine_job,
    sync_fine_for_transaction,
)
from app.services.notification_service import create_notification
from app.services.settings_service import ensure_default_settings


DEPARTMENTS_DATA = [
    {
        "code": "CSE",
        "name": "Computer Science and Engineering",
        "short_name": "Computer Science",
        "accent_color": "#064E3B",
        "description": "Core algorithms, systems programming, operating systems, databases, computer networks, and software engineering.",
        "subjects": ["Programming in C", "Data Structures & Algorithms", "Operating Systems", "Database Management Systems", "Computer Networks", "Software Engineering"],
    },
    {
        "code": "ISE",
        "name": "Information Science and Engineering",
        "short_name": "Information Science",
        "accent_color": "#065F46",
        "description": "Distributed computing, web architectures, information security, data mining, and enterprise software design.",
        "subjects": ["Web Technologies", "Information Security", "Distributed Systems", "Object-Oriented Design", "Cloud Computing"],
    },
    {
        "code": "AIDS",
        "name": "Artificial Intelligence and Data Science",
        "short_name": "AI & Data Science",
        "accent_color": "#047857",
        "description": "Machine learning, deep learning, statistical pattern recognition, data wrangling, and intelligent agents.",
        "subjects": ["Machine Learning", "Pattern Recognition", "Data Analysis", "Deep Learning", "Artificial Intelligence"],
    },
    {
        "code": "ECE",
        "name": "Electronics and Communication Engineering",
        "short_name": "Electronics & Comm.",
        "accent_color": "#115E59",
        "description": "Analog & digital electronics, VLSI circuits, signal processing, semiconductor devices, and communication theory.",
        "subjects": ["Microelectronic Circuits", "Digital Logic Design", "Signals and Systems", "Electronic Devices", "Communication Systems"],
    },
    {
        "code": "EEE",
        "name": "Electrical and Electronics Engineering",
        "short_name": "Electrical & Electronics",
        "accent_color": "#134E4A",
        "description": "Electrical machines, power systems, high-voltage engineering, power electronics, and control engineering.",
        "subjects": ["Basic Electrical Engineering", "Electrical Machines", "Power Systems", "Control Systems", "Power Electronics"],
    },
    {
        "code": "ME",
        "name": "Mechanical Engineering",
        "short_name": "Mechanical",
        "accent_color": "#1E3A2F",
        "description": "Engineering mechanics, thermodynamics, heat transfer, manufacturing processes, and strength of materials.",
        "subjects": ["Engineering Mechanics", "Thermal Engineering", "Manufacturing Technology", "Engineering Thermodynamics", "Strength of Materials"],
    },
    {
        "code": "CE",
        "name": "Civil Engineering",
        "short_name": "Civil",
        "accent_color": "#2D4F3E",
        "description": "Geotechnical engineering, surveying, structural analysis, concrete design, and transportation engineering.",
        "subjects": ["Surveying", "Soil Mechanics & Foundations", "Strength of Materials", "Reinforced Concrete Design", "Fluid Mechanics"],
    },
    {
        "code": "CH",
        "name": "Chemical Engineering",
        "short_name": "Chemical",
        "accent_color": "#14532D",
        "description": "Chemical reaction engineering, mass transfer, process thermodynamics, and unit operations.",
        "subjects": ["Chemical Process Calculations", "Chemical Reaction Engineering", "Mass Transfer Operations", "Process Thermodynamics"],
    },
    {
        "code": "BT",
        "name": "Biotechnology",
        "short_name": "Biotechnology",
        "accent_color": "#166534",
        "description": "Molecular biology, bioprocess engineering, genetics, bioinformatics, and biochemical thermodynamics.",
        "subjects": ["Bioprocess Engineering", "Molecular Biology", "Bioinformatics", "Biochemistry"],
    },
    {
        "code": "FYE",
        "name": "First-Year Engineering and Basic Sciences",
        "short_name": "First-Year Sciences",
        "accent_color": "#0F5132",
        "description": "Foundational engineering mathematics, applied physics, engineering chemistry, and engineering mechanics for Semesters 1 & 2.",
        "subjects": ["Engineering Mathematics", "Engineering Physics", "Engineering Chemistry", "Engineering Mechanics"],
    },
]

# Strictly do not invent ISBN, publisher, edition, publication_year, or cover_image_url.
STARTER_BOOKS = [
    # CSE (6)
    ("The C Programming Language", "Brian Kernighan and Dennis Ritchie", "CSE", 2, "Programming in C", "Foundational guide to the C language covering types, operators, control flow, pointers, structures, and the UNIX interface.", "CSE-A1", 4),
    ("Introduction to Algorithms", "Thomas H. Cormen et al.", "CSE", 4, "Data Structures & Algorithms", "Comprehensive textbook on algorithm design and analysis, dynamic programming, graph algorithms, and NP-completeness.", "CSE-A2", 3),
    ("Operating System Concepts", "Abraham Silberschatz et al.", "CSE", 4, "Operating Systems", "Core principles of process management, concurrency, CPU scheduling, memory management, virtual memory, and file systems.", "CSE-B1", 4),
    ("Database System Concepts", "Silberschatz, Korth and Sudarshan", "CSE", 5, "Database Management Systems", "Relational model, SQL, normalization, transaction management, concurrency control, and storage indexing.", "CSE-B2", 3),
    ("Computer Networking: A Top-Down Approach", "Kurose and Ross", "CSE", 5, "Computer Networks", "Protocol layers from application down to physical layer covering HTTP, TCP/UDP, routing, and wireless networks.", "CSE-C1", 2),
    ("Clean Code", "Robert C. Martin", "CSE", 6, "Software Engineering", "Handbook of agile software craftsmanship covering naming, functions, unit testing, refactoring, and clean architecture.", "CSE-C2", 3),

    # ECE (5)
    ("Microelectronic Circuits", "Sedra and Smith", "ECE", 4, "Microelectronic Circuits", "Analysis and design of analog and digital microelectronic circuits using diodes, MOSFETs, BJTs, and operational amplifiers.", "ECE-A1", 3),
    ("Digital Design", "M. Morris Mano", "ECE", 3, "Digital Logic Design", "Boolean algebra, combinational and sequential logic, synchronous state machines, registers, and HDL modeling.", "ECE-A2", 4),
    ("Signals and Systems", "Oppenheim and Willsky", "ECE", 4, "Signals and Systems", "Continuous-time and discrete-time signals, LTI systems, Fourier series and transforms, Laplace, and Z-transforms.", "ECE-B1", 3),
    ("Electronic Devices and Circuit Theory", "Boylestad and Nashelsky", "ECE", 3, "Electronic Devices", "Semiconductor diode applications, BJT and FET biasing, small-signal analysis, and power amplifiers.", "ECE-B2", 3),
    ("Communication Systems", "Simon Haykin", "ECE", 5, "Communication Systems", "Analog and digital modulation, random processes, noise analysis, information theory, and error-control coding.", "ECE-C1", 2),

    # EEE (4)
    ("Electrical Technology", "B.L. Theraja", "EEE", 3, "Basic Electrical Engineering", "DC/AC network theorems, polyphase circuits, transformers, DC machines, and electrical instrumentation.", "EEE-A1", 4),
    ("Electrical Machinery", "P.S. Bimbhra", "EEE", 4, "Electrical Machines", "Theory, equivalent circuits, and performance of transformers, induction motors, synchronous generators, and DC machines.", "EEE-A2", 3),
    ("Power System Engineering", "Nagrath and Kothari", "EEE", 6, "Power Systems", "Transmission line parameters, load flow studies, symmetrical faults, stability analysis, and economic dispatch.", "EEE-B1", 3),
    ("Control Systems Engineering", "Nagrath and Gopal", "EEE", 5, "Control Systems", "Transfer functions, block diagrams, root locus, Bode and Nyquist stability criteria, and state-space analysis.", "EEE-B2", 3),

    # Mechanical (5)
    ("Engineering Mechanics", "R.C. Hibbeler", "ME", 3, "Engineering Mechanics", "Statics and dynamics of particles and rigid bodies, equilibrium, friction, kinematics, and kinetics.", "ME-A1", 4),
    ("Thermal Engineering", "Khurmi and Gupta", "ME", 5, "Thermal Engineering", "Laws of thermodynamics, steam turbines, internal combustion engines, air compressors, and refrigeration cycles.", "ME-A2", 3),
    ("Manufacturing Technology", "P.N. Rao", "ME", 4, "Manufacturing Technology", "Foundry, welding, metal forming, machining processes, CNC systems, and metrology fundamentals.", "ME-B1", 3),
    ("Engineering Thermodynamics", "P.K. Nag", "ME", 3, "Engineering Thermodynamics", "First and second laws, entropy, availability, properties of pure substances, and thermodynamic power cycles.", "ME-B2", 3),
    ("Strength of Materials", "R.K. Bansal", "ME", 4, "Strength of Materials", "Simple stresses and strains, shear force and bending moment diagrams, torsion, columns, and deflections.", "ME-C1", 4),

    # Civil (4)
    ("Surveying", "B.C. Punmia", "CE", 3, "Surveying", "Chain, compass, theodolite, leveling, tachometry, trigonometric leveling, and curve setting for civil projects.", "CE-A1", 3),
    ("Soil Mechanics and Foundation Engineering", "B.C. Punmia", "CE", 5, "Soil Mechanics & Foundations", "Soil classification, permeability, consolidation, shear strength, earth pressure, and shallow/deep foundations.", "CE-A2", 3),
    ("Strength of Materials", "R.K. Bansal", "CE", 4, "Strength of Materials", "Structural stress analysis, bending stresses in beams, principal stresses, and column buckling for civil structures.", "CE-B1", 3),
    ("Design of Reinforced Concrete Structures", "N. Krishna Raju", "CE", 6, "Reinforced Concrete Design", "Limit state design of beams, slabs, columns, footings, staircases, and retaining walls.", "CE-B2", 2),

    # AI & Data Science (5)
    ("Hands-On Machine Learning", "Aurélien Géron", "AIDS", 5, "Machine Learning", "Practical machine learning and neural network workflows with scikit-learn, Keras, and TensorFlow.", "AI-A1", 3),
    ("Pattern Recognition and Machine Learning", "Christopher Bishop", "AIDS", 6, "Pattern Recognition", "Bayesian inference, graphical models, kernel methods, mixture models, and expectation maximization.", "AI-A2", 2),
    ("Python for Data Analysis", "Wes McKinney", "AIDS", 4, "Data Analysis", "Data wrangling, cleaning, aggregation, and time-series analysis using pandas, NumPy, and Jupyter.", "AI-B1", 4),
    ("Deep Learning", "Goodfellow, Bengio and Courville", "AIDS", 7, "Deep Learning", "Mathematical foundations and architectures of deep feedforward, convolutional, and recurrent neural networks.", "AI-B2", 2),
    ("Artificial Intelligence: A Modern Approach", "Russell and Norvig", "AIDS", 5, "Artificial Intelligence", "Intelligent agents, heuristic search, adversarial games, knowledge representation, planning, and probabilistic reasoning.", "AI-C1", 3),

    # First-Year Engineering (4)
    ("Higher Engineering Mathematics", "B.S. Grewal", "FYE", 1, "Engineering Mathematics", "Differential calculus, matrices, vector calculus, differential equations, Laplace transforms, and numerical methods.", "FYE-A1", 6),
    ("Engineering Physics", "Gaur and Gupta", "FYE", 1, "Engineering Physics", "Wave optics, lasers, fiber optics, quantum mechanics, crystallography, and dielectric materials.", "FYE-A2", 5),
    ("Engineering Chemistry", "Jain and Jain", "FYE", 2, "Engineering Chemistry", "Water technology, electrochemistry, corrosion, polymers, fuels, and phase rule applications.", "FYE-B1", 5),
    ("Engineering Mechanics", "S.S. Bhavikatti", "FYE", 2, "Engineering Mechanics", "Coplanar forces, trusses, centroid, moment of inertia, friction, and rectilinear motion for first-year students.", "FYE-B2", 5),

    # Additional ISE, Chemical, Biotechnology & CSE/ECE titles to reach 42 entries (>= 40)
    ("Designing Data-Intensive Applications", "Martin Kleppmann", "ISE", 6, "Distributed Systems", "Reliable, scalable, and maintainable distributed data systems covering replication, partitioning, and stream processing.", "ISE-A1", 3),
    ("Cryptography and Network Security", "William Stallings", "ISE", 6, "Information Security", "Symmetric ciphers, public-key cryptography, hash functions, digital signatures, and network security protocols.", "ISE-A2", 3),
    ("Software Engineering", "Ian Sommerville", "ISE", 5, "Object-Oriented Design", "Software processes, agile development, requirements engineering, system modeling, and dependability.", "ISE-B1", 3),
    ("Basic Principles and Calculations in Chemical Engineering", "David M. Himmelblau", "CH", 3, "Chemical Process Calculations", "Material balances, energy balances, stoichiometry, and multiphase process calculations.", "CH-A1", 3),
    ("Chemical Reaction Engineering", "Octave Levenspiel", "CH", 5, "Chemical Reaction Engineering", "Kinetics of homogeneous reactions, ideal batch/plug-flow/mixed reactors, and non-ideal flow modeling.", "CH-A2", 3),
    ("Mass Transfer Operations", "Robert E. Treybal", "CH", 6, "Mass Transfer Operations", "Molecular diffusion, interphase mass transfer, distillation, gas absorption, liquid extraction, and drying.", "CH-B1", 2),
    ("Bioprocess Engineering Principles", "Pauline M. Doran", "BT", 5, "Bioprocess Engineering", "Bioreactor stoichiometry, mass and energy balances in bioprocesses, aeration, agitation, and sterilization.", "BT-A1", 3),
    ("Molecular Biology of the Cell", "Bruce Alberts et al.", "BT", 4, "Molecular Biology", "Cell organization, DNA replication, transcription, translation, membrane transport, and cell signaling.", "BT-A2", 2),
    ("Bioinformatics: Sequence and Genome Analysis", "David W. Mount", "BT", 6, "Bioinformatics", "Sequence alignment, phylogenetic analysis, gene prediction, and protein structure prediction algorithms.", "BT-B1", 2),
]

DEMO_STUDENTS = [
    ("Aarav Sharma", "1JS23CS001", "aarav.sharma@bookbridge.edu", "+919845011001", "CSE", 5),
    ("Diya Nair", "1JS23CS014", "diya.nair@bookbridge.edu", "+919845011002", "CSE", 5),
    ("Rohan Kulkarni", "1JS24CS032", "rohan.kulkarni@bookbridge.edu", "+919845011003", "CSE", 3),
    ("Ananya Deshmukh", "1JS22IS008", "ananya.deshmukh@bookbridge.edu", "+919845011004", "ISE", 6),
    ("Karthik Gowda", "1JS23IS021", "karthik.gowda@bookbridge.edu", "+919845011005", "ISE", 5),
    ("Meera Iyer", "1JS23AI004", "meera.iyer@bookbridge.edu", "+919845011006", "AIDS", 5),
    ("Siddharth Verma", "1JS22AI019", "siddharth.verma@bookbridge.edu", "+919845011007", "AIDS", 7),
    ("Pooja Hegde", "1JS23EC011", "pooja.hegde@bookbridge.edu", "+919845011008", "ECE", 4),
    ("Vikram Rao", "1JS22EC045", "vikram.rao@bookbridge.edu", "+919845011009", "ECE", 6),
    ("Neha Joshi", "1JS23EE007", "neha.joshi@bookbridge.edu", "+919845011010", "EEE", 5),
    ("Arjun Menon", "1JS22EE028", "arjun.menon@bookbridge.edu", "+919845011011", "EEE", 6),
    ("Sneha Patil", "1JS23ME015", "sneha.patil@bookbridge.edu", "+919845011012", "ME", 4),
    ("Aditya Shetty", "1JS22ME039", "aditya.shetty@bookbridge.edu", "+919845011013", "ME", 7),
    ("Kavya Bhat", "1JS23CE009", "kavya.bhat@bookbridge.edu", "+919845011014", "CE", 5),
    ("Pranav Reddy", "1JS22CE030", "pranav.reddy@bookbridge.edu", "+919845011015", "CE", 6),
    ("Ishita Roy", "1JS23CH005", "ishita.roy@bookbridge.edu", "+919845011016", "CH", 5),
    ("Nikhil Bansal", "1JS23BT012", "nikhil.bansal@bookbridge.edu", "+919845011017", "BT", 4),
    ("Tanvi Kapoor", "1JS26FY003", "tanvi.kapoor@bookbridge.edu", "+919845011018", "FYE", 1),
    ("Harshith Kumar", "1JS26FY024", "harshith.kumar@bookbridge.edu", "+919845011019", "FYE", 2),
    ("Shruti Mishra", "1JS24CS055", "shruti.mishra@bookbridge.edu", "+919845011020", "CSE", 4),
]


def seed_database_if_empty(db: Session):
    ensure_default_settings(db)
    if db.query(Department).count() > 0:
        return

    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # 1. Create Departments
    dept_map = {}
    for d in DEPARTMENTS_DATA:
        dept = Department(
            code=d["code"],
            name=d["name"],
            short_name=d["short_name"],
            description=d["description"],
            subjects_json=json.dumps(d["subjects"]),
            accent_color=d["accent_color"],
        )
        db.add(dept)
        db.flush()
        dept_map[d["code"]] = dept

    # 2. Create Admin & Librarian demo accounts
    admin_user = User(
        email="admin@bookbridge.edu",
        password_hash=hash_password("admin123"),
        role="admin",
        full_name="Dr. Ramesh Chandra (Chief Administrator)",
        is_demo=True,
    )
    librarian_user = User(
        email="librarian@bookbridge.edu",
        password_hash=hash_password("librarian123"),
        role="librarian",
        full_name="Meenakshi Sundaram (Senior Librarian)",
        is_demo=True,
    )
    db.add_all([admin_user, librarian_user])
    db.flush()

    # 3. Create 20 Demo Students
    student_hash = hash_password("student123")
    students_by_usn = {}
    for idx, (name, usn, email, mobile, dept_code, sem) in enumerate(DEMO_STUDENTS):
        u = User(
            email=email,
            password_hash=student_hash,
            role="student",
            full_name=name,
            is_demo=True,
        )
        db.add(u)
        db.flush()
        st = Student(
            user_id=u.id,
            usn=usn,
            mobile_number=mobile,
            department_id=dept_map[dept_code].id,
            semester=sem,
            borrowing_limit=4,
            is_demo=True,
        )
        db.add(st)
        db.flush()
        students_by_usn[usn] = st

    # 4. Create 42 Starter Books + Physical Copies
    books_by_title = {}
    for idx, (title, author, dept_code, sem, subject, desc, shelf, copy_count) in enumerate(STARTER_BOOKS, start=1):
        slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:45]
        cover_url = f"/covers/{idx:02d}-{dept_code.lower()}-{slug}.jpg"
        book = Book(
            title=title,
            author=author,
            isbn=None,
            publisher=None,
            edition=None,
            publication_year=None,
            department_id=dept_map[dept_code].id,
            semester=sem,
            subject=subject,
            description=desc,
            cover_image_url=cover_url,
            shelf_number=shelf,
            metadata_verified=False,
            total_copies=copy_count,
            available_copies=copy_count,
            is_demo=True,
        )
        db.add(book)
        db.flush()

        for c in range(1, copy_count + 1):
            cond = "New" if c == 1 and idx % 3 == 0 else ("Fair" if c == copy_count and idx % 4 == 0 else "Good")
            db.add(
                BookCopy(
                    book_id=book.id,
                    copy_code=f"{dept_code}-{book.id:03d}-C{c}",
                    condition=cond,
                    status="available",
                )
            )
        db.flush()
        books_by_title[(title, dept_code)] = book

    def _checkout_demo(student_usn: str, title: str, dept_code: str, issue_offset_days: int, period_days: int = 14, returned: bool = False, return_offset_from_issue: int = 10):
        st = students_by_usn[student_usn]
        bk = books_by_title[(title, dept_code)]
        copy = db.query(BookCopy).filter(BookCopy.book_id == bk.id, BookCopy.status == "available").first()
        if not copy:
            return None
        issue_dt = now + timedelta(days=issue_offset_days)
        due_dt = issue_dt + timedelta(days=period_days)
        tx = BorrowTransaction(
            student_id=st.id,
            book_id=bk.id,
            copy_id=copy.id,
            status="returned" if returned else "issued",
            requested_at=issue_dt - timedelta(hours=3),
            approved_at=issue_dt - timedelta(hours=1),
            approved_by_id=librarian_user.id,
            issue_date=issue_dt,
            due_date=due_dt,
            return_date=(issue_dt + timedelta(days=return_offset_from_issue)) if returned else None,
            borrowing_period_days=period_days,
            daily_fine_rate=10.0,
            is_demo=True,
        )
        db.add(tx)
        db.flush()

        if returned:
            sync_fine_for_transaction(db, tx, reference_date=tx.return_date.date())
            db.add(
                ReturnRecord(
                    transaction_id=tx.id,
                    copy_id=copy.id,
                    returned_by_student_id=st.id,
                    processed_by_user_id=librarian_user.id,
                    actual_return_date=tx.return_date,
                    condition_on_return="Good",
                    final_fine_amount=tx.current_fine_amount,
                    resolution_status="resolved",
                    receipt_number=f"BB-RET-DEMO-{tx.id:04d}",
                )
            )
        else:
            copy.status = "borrowed"
            bk.available_copies = max(0, bk.available_copies - 1)
            msg = build_issue_confirmation_message(st.user.full_name, bk.title, issue_dt, due_dt, 10.0)
            create_notification(
                db=db,
                user_id=st.user_id,
                notif_type="book_issued",
                title=f"Book Issued: {bk.title}",
                message=msg,
                related_entity_type="borrow_transaction",
                related_entity_id=tx.id,
                dispatch_external=False,
                is_demo=True,
            )
        return tx

    # 5. Populate realistic active, upcoming, overdue, and returned transactions
    # Aarav Sharma (primary demo student): 1 book due in 3 days, 1 overdue by 2 days (₹20), 1 returned history
    _checkout_demo("1JS23CS001", "Operating System Concepts", "CSE", issue_offset_days=-11, period_days=14)
    _checkout_demo("1JS23CS001", "Database System Concepts", "CSE", issue_offset_days=-16, period_days=14)
    _checkout_demo("1JS23CS001", "The C Programming Language", "CSE", issue_offset_days=-30, period_days=14, returned=True, return_offset_from_issue=11)

    # Diya Nair: due in 2 days (triggers 2-day reminder!) + due today
    _checkout_demo("1JS23CS014", "Introduction to Algorithms", "CSE", issue_offset_days=-12, period_days=14)
    _checkout_demo("1JS23CS014", "Clean Code", "CSE", issue_offset_days=-14, period_days=14)

    # Make "Computer Networking: A Top-Down Approach" (2 copies) completely unavailable!
    _checkout_demo("1JS24CS032", "Computer Networking: A Top-Down Approach", "CSE", issue_offset_days=-19, period_days=14)  # 5 days overdue (₹50)
    _checkout_demo("1JS24CS055", "Computer Networking: A Top-Down Approach", "CSE", issue_offset_days=-4, period_days=14)

    # Make "Deep Learning" (2 copies) completely unavailable too!
    _checkout_demo("1JS23AI004", "Deep Learning", "AIDS", issue_offset_days=-15, period_days=14)  # 1 day overdue (₹10)
    _checkout_demo("1JS22AI019", "Deep Learning", "AIDS", issue_offset_days=-6, period_days=14)

    # Other departments
    _checkout_demo("1JS23EC011", "Microelectronic Circuits", "ECE", issue_offset_days=-17, period_days=14)  # 3 days overdue (₹30)
    _checkout_demo("1JS22EC045", "Communication Systems", "ECE", issue_offset_days=-5, period_days=14)
    _checkout_demo("1JS23EE007", "Control Systems Engineering", "EEE", issue_offset_days=-10, period_days=14)
    _checkout_demo("1JS23ME015", "Engineering Thermodynamics", "ME", issue_offset_days=-21, period_days=14)  # 7 days overdue (₹70)
    _checkout_demo("1JS23CE009", "Design of Reinforced Concrete Structures", "CE", issue_offset_days=-8, period_days=14)
    _checkout_demo("1JS26FY003", "Higher Engineering Mathematics", "FYE", issue_offset_days=-3, period_days=14)
    _checkout_demo("1JS23IS021", "Designing Data-Intensive Applications", "ISE", issue_offset_days=-18, period_days=14, returned=True, return_offset_from_issue=17)  # 3 days late -> ₹30 fine on return

    # Record a sample partial/paid fine on Karthik Gowda's returned late book
    db.flush()
    karthik_fine = (
        db.query(FineRecord)
        .filter(FineRecord.student_id == students_by_usn["1JS23IS021"].id)
        .first()
    )
    if karthik_fine:
        db.add(
            PaymentRecord(
                fine_id=karthik_fine.id,
                student_id=karthik_fine.student_id,
                amount=30.0,
                payment_method="UPI",
                reference_number="BB-PAY-DEMO-0001",
                recorded_by_id=librarian_user.id,
                notes="Settled at return counter.",
            )
        )
        karthik_fine.paid_amount = 30.0
        karthik_fine.status = "paid"

    # Pending borrow requests awaiting librarian approval
    pending_bk = books_by_title[("Hands-On Machine Learning", "AIDS")]
    pending_copy = db.query(BookCopy).filter(BookCopy.book_id == pending_bk.id, BookCopy.status == "available").first()
    if pending_copy:
        pending_copy.status = "reserved"
        pending_bk.available_copies -= 1
        db.add(
            BorrowTransaction(
                student_id=students_by_usn["1JS23CS001"].id,
                book_id=pending_bk.id,
                copy_id=pending_copy.id,
                status="pending",
                requested_at=now - timedelta(hours=5),
                borrowing_period_days=14,
                daily_fine_rate=10.0,
                notes="Needed for Machine Learning elective mini-project.",
                is_demo=True,
            )
        )

    pending_bk2 = books_by_title[("Signals and Systems", "ECE")]
    pending_copy2 = db.query(BookCopy).filter(BookCopy.book_id == pending_bk2.id, BookCopy.status == "available").first()
    if pending_copy2:
        pending_copy2.status = "reserved"
        pending_bk2.available_copies -= 1
        db.add(
            BorrowTransaction(
                student_id=students_by_usn["1JS23EC011"].id,
                book_id=pending_bk2.id,
                copy_id=pending_copy2.id,
                status="pending",
                requested_at=now - timedelta(hours=2),
                borrowing_period_days=14,
                daily_fine_rate=10.0,
                notes="Preparing for internal assessment.",
                is_demo=True,
            )
        )

    # Saved books for demo student Aarav
    db.add_all([
        SavedBook(student_id=students_by_usn["1JS23CS001"].id, book_id=books_by_title[("Introduction to Algorithms", "CSE")].id),
        SavedBook(student_id=students_by_usn["1JS23CS001"].id, book_id=books_by_title[("Clean Code", "CSE")].id),
    ])

    # 6. Book Donations & Exchange Requests (unverified pending + verified approved)
    don1 = Donation(
        donor_student_id=students_by_usn["1JS22AI019"].id,
        donor_name="Siddharth Verma",
        donor_email="siddharth.verma@bookbridge.edu",
        donor_mobile="+919845011007",
        title="Python for Data Analysis",
        author="Wes McKinney",
        department_id=dept_map["AIDS"].id,
        subject="Data Analysis",
        edition="3rd Edition",
        condition="Good",
        is_available_for_exchange=True,
        status="approved",
        reviewer_id=librarian_user.id,
        review_notes="Verified physical condition at desk; approved for student exchange.",
        is_demo=True,
        reviewed_at=now - timedelta(days=3),
    )
    don2 = Donation(
        donor_student_id=students_by_usn["1JS22EC045"].id,
        donor_name="Vikram Rao",
        donor_email="vikram.rao@bookbridge.edu",
        donor_mobile="+919845011009",
        title="Digital Design",
        author="M. Morris Mano",
        department_id=dept_map["ECE"].id,
        subject="Digital Logic Design",
        edition="5th Edition",
        condition="Good",
        is_available_for_exchange=True,
        status="approved",
        reviewer_id=librarian_user.id,
        review_notes="Clean copy with no missing pages.",
        is_demo=True,
        reviewed_at=now - timedelta(days=2),
    )
    don3 = Donation(
        donor_student_id=students_by_usn["1JS23CS001"].id,
        donor_name="Aarav Sharma",
        donor_email="aarav.sharma@bookbridge.edu",
        donor_mobile="+919845011001",
        title="Higher Engineering Mathematics",
        author="B.S. Grewal",
        department_id=dept_map["FYE"].id,
        subject="Engineering Mathematics",
        edition="44th Edition",
        condition="Fair",
        is_available_for_exchange=True,
        status="pending",
        is_demo=True,
    )
    db.add_all([don1, don2, don3])
    db.flush()

    ex1 = ExchangeRequest(
        requester_student_id=students_by_usn["1JS23CS001"].id,
        target_donation_id=don1.id,
        offered_book_title="Engineering Physics",
        offered_book_author="Gaur and Gupta",
        offered_book_edition="2022 Reprint",
        offered_book_condition="Good",
        message="Would love to exchange my 1st-year Physics textbook for Python for Data Analysis.",
        status="pending",
        is_demo=True,
    )
    ex2 = ExchangeRequest(
        requester_student_id=students_by_usn["1JS23EC011"].id,
        target_donation_id=don2.id,
        offered_book_title="Electronic Devices and Circuit Theory",
        offered_book_author="Boylestad and Nashelsky",
        offered_book_edition="11th Edition",
        offered_book_condition="Good",
        message="Exchanging for semester 3 Digital Logic lab prep.",
        status="completed",
        reviewer_id=librarian_user.id,
        review_notes="Exchange verified and handed over at BookBridge counter.",
        is_demo=True,
    )
    db.add_all([ex1, ex2])
    db.commit()

    # 7. Run daily reminder & fine accrual job so overdue demo books immediately calculate fines & send notifications
    run_daily_reminder_and_fine_job(db, reference_date=now.date())
