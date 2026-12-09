import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Bookmark,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { BookCoverArt } from '../components/BookCoverArt';
import { useAuth } from '../context/AuthContext';
import type { Book } from '../types';

export const BookDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshNotifications } = useAuth();

  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const loadBook = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Book>(`/api/books/${id}`);
      setBook(data);
    } catch {
      setBook(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBook();
  }, [id, user]);

  const handleBorrowRequest = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch('/api/borrow/request', {
        method: 'POST',
        body: JSON.stringify({ book_id: Number(id), notes: notes.trim() || null }),
      });
      setFeedback({
        type: 'ok',
        msg: 'Borrow request submitted! A copy has been reserved while the librarian reviews & issues your book.',
      });
      setNotes('');
      await loadBook();
      refreshNotifications();
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSave = async () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      const res = await apiFetch<{ saved: boolean }>(`/api/books/${id}/save`, { method: 'POST' });
      setBook((prev) => (prev ? { ...prev, is_saved: res.saved } : prev));
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-96 rounded-2xl bg-white border border-[#E7E0D3] animate-pulse" />
      </div>
    );
  }

  if (!book) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="font-editorial text-2xl font-bold">Textbook Not Found</h2>
        <Link to="/" className="mt-4 inline-block text-sm font-semibold text-[#064E3B] hover:underline">
          ← Return to Catalogue
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#52665E] hover:text-[#064E3B] mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Catalogue
      </Link>

      <div className="bg-white rounded-2xl border border-[#E7E0D3] shadow-sm overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Cover Column */}
          <div className="md:col-span-4 p-6 bg-[#FAF7F2] border-b md:border-b-0 md:border-r border-[#E7E0D3] flex flex-col justify-between">
            <div className="h-72 rounded-xl overflow-hidden shadow-md border border-[#E2D9C8]">
              <BookCoverArt
                title={book.title}
                author={book.author}
                departmentCode={book.department_code}
                subject={book.subject}
                semester={book.semester}
                coverImageUrl={book.cover_image_url}
                accentColor={book.accent_color}
              />
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E7E0D3]">
                <span className="text-[#52665E] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C89B3C]" /> Shelf Location
                </span>
                <span className="font-tabular font-bold text-[#11221B]">{book.shelf_number}</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E7E0D3]">
                <span className="text-[#52665E] flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#065F46]" /> Loan Period
                </span>
                <span className="font-semibold text-[#11221B]">14 Days (₹10/day late fine)</span>
              </div>
            </div>
          </div>

          {/* Metadata & Borrow Action Column */}
          <div className="md:col-span-8 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#064E3B] text-xs font-semibold">
                    {book.department_name}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E7E0D3] text-xs font-medium text-[#3E524A]">
                    Semester {book.semester} • {book.subject}
                  </span>
                </div>
                {user?.role === 'student' && (
                  <button
                    onClick={handleToggleSave}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      book.is_saved
                        ? 'bg-[#F6EBD0] border-[#C89B3C] text-[#11221B]'
                        : 'bg-white border-[#D7CFC0] text-[#52665E] hover:border-[#064E3B]'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={book.is_saved ? 'currentColor' : 'none'} />
                    {book.is_saved ? 'Saved' : 'Save Book'}
                  </button>
                )}
              </div>

              <h1 className="mt-3 font-editorial text-2xl sm:text-3xl font-bold text-[#11221B]">
                {book.title}
              </h1>
              <p className="mt-1 text-base text-[#52665E] font-medium">by {book.author}</p>

              <p className="mt-4 text-sm text-[#3E524A] leading-relaxed">{book.description}</p>

              {/* Bibliographic Grid */}
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3]">
                  <div className="text-[#52665E]">ISBN</div>
                  <div className="mt-0.5 font-tabular font-semibold text-[#11221B]">
                    {book.isbn || <span className="text-[#7B8F86] font-sans italic">Unverified</span>}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3]">
                  <div className="text-[#52665E]">Publisher</div>
                  <div className="mt-0.5 font-semibold text-[#11221B]">
                    {book.publisher || <span className="text-[#7B8F86] italic font-normal">Unverified</span>}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3]">
                  <div className="text-[#52665E]">Edition</div>
                  <div className="mt-0.5 font-semibold text-[#11221B]">
                    {book.edition || <span className="text-[#7B8F86] italic font-normal">Unverified</span>}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3]">
                  <div className="text-[#52665E]">Year</div>
                  <div className="mt-0.5 font-tabular font-semibold text-[#11221B]">
                    {book.publication_year || <span className="text-[#7B8F86] font-sans italic font-normal">Unverified</span>}
                  </div>
                </div>
              </div>

              {!book.metadata_verified && (
                <p className="mt-2 text-[11px] text-[#52665E] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-[#C89B3C]" />
                  Bibliographic metadata (ISBN/edition/year) awaits librarian verification in the Catalogue Manager.
                </p>
              )}
            </div>

            {/* Feedback */}
            {feedback && (
              <div
                className={`mt-5 p-3.5 rounded-xl text-sm border ${
                  feedback.type === 'ok'
                    ? 'bg-[#ECFDF5] border-[#065F46]/30 text-[#064E3B]'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {feedback.msg}
              </div>
            )}

            {/* Borrow Box */}
            <div className="mt-6 pt-5 border-t border-[#E7E0D3]">
              {book.student_active_status ? (
                <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#065F46]/30 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5 text-sm text-[#064E3B] font-semibold">
                    <BookOpenCheck className="w-5 h-5" />
                    You currently have an active transaction ({book.student_active_status}) for this textbook.
                  </div>
                  <Link
                    to="/dashboard"
                    className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold"
                  >
                    View on Dashboard
                  </Link>
                </div>
              ) : book.available_copies > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#065F46]">
                      <CheckCircle2 className="w-4 h-4" />
                      {book.available_copies} of {book.total_copies} physical copies available
                    </span>
                    <span className="text-xs text-[#52665E]">Approved &amp; issued at BookBridge Desk</span>
                  </div>

                  {(!user || user.role === 'student') && (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional note for librarian (e.g. Exam prep)..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:bg-white focus:outline-none focus:border-[#064E3B]"
                      />
                      <button
                        onClick={handleBorrowRequest}
                        disabled={busy}
                        className="px-6 py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#065F46] text-white text-sm font-semibold transition-colors disabled:opacity-60 shrink-0"
                      >
                        {busy ? 'Submitting...' : user ? 'Borrow This Book' : 'Sign In to Borrow'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#C89B3C]/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-[#C89B3C] shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-editorial font-semibold text-[#11221B]">
                        All {book.total_copies} library copies are currently borrowed
                      </h4>
                      <p className="text-xs text-[#52665E] mt-0.5">
                        Save this book to your wishlist or check student-donated copies in the Book Exchange.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/exchange"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C89B3C] hover:bg-[#B88B2E] text-[#11221B] text-xs font-bold shrink-0"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Check Book Exchange
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Physical Copies Table */}
        {book.copies && book.copies.length > 0 && (
          <div className="border-t border-[#E7E0D3] px-6 py-5 bg-[#FAF7F2]/60">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-3">
              Physical Copy Inventory ({book.copies.length} copies)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {book.copies.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-white border border-[#E7E0D3] flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-tabular font-semibold text-[#11221B]">{c.copy_code}</div>
                    <div className="text-[#52665E]">Condition: {c.condition}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold capitalize ${
                      c.status === 'available'
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : c.status === 'reserved'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
