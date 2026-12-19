import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
import threading
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import IS_VERCEL, UPLOAD_DIR
from app.database import Base, SessionLocal, engine
from app.routers import admin, auth, books, borrowing, exchange, fines, notifications
from app.services.fine_scheduler_service import run_daily_reminder_and_fine_job
from app.services.seed_service import seed_database_if_empty

_init_lock = threading.Lock()
_initialized = False


def ensure_database_ready():
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            seed_database_if_empty(db)
            run_daily_reminder_and_fine_job(db)
        finally:
            db.close()
        _initialized = True


async def _daily_scheduler_loop():
    """Background task checking due dates & accruing overdue fines periodically (for long-running servers)."""
    while True:
        try:
            await asyncio.sleep(3600)
            db = SessionLocal()
            try:
                run_daily_reminder_and_fine_job(db)
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_database_ready()
    task = None
    if not IS_VERCEL:
        task = asyncio.create_task(_daily_scheduler_loop())
    try:
        yield
    finally:
        if task:
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title="BOOKBRIDGE API",
    description="Digital Public Library and Engineering Book Exchange System — One Library. Every Branch. Unlimited Knowledge.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def _ensure_init_middleware(request, call_next):
    ensure_database_ready()
    return await call_next(request)


app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(auth.router)
app.include_router(books.router)
app.include_router(borrowing.router)
app.include_router(fines.router)
app.include_router(exchange.router)
app.include_router(notifications.router)
app.include_router(admin.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "BOOKBRIDGE",
        "tagline": "One Library. Every Branch. Unlimited Knowledge.",
        "environment": "vercel" if IS_VERCEL else "local",
    }


FRONTEND_DIST_DIR = (Path(__file__).resolve().parent.parent.parent / "frontend" / "dist").resolve()


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend_spa(full_path: str):
    if full_path.startswith("api/") or full_path == "api" or full_path.startswith("uploads/"):
        raise HTTPException(status_code=404, detail="Not Found")
    if not FRONTEND_DIST_DIR.is_dir():
        raise HTTPException(status_code=404, detail="Frontend build not found")
    if full_path:
        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if candidate.is_relative_to(FRONTEND_DIST_DIR) and candidate.is_file():
            return FileResponse(candidate)
    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    raise HTTPException(status_code=404, detail="Frontend index.html not found")
