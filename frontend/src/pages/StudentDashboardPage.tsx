import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookCheck,
  Bookmark,
  CalendarClock,
  Clock,
  IndianRupee,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type { Book, BorrowTransaction } from '../types';

interface DashboardData {
  student: {
    id: number;
    full_name: string;
    usn: string;
    email: string;
    mobile_number: string;
    department_code: string;
    department_name: string;
    semester: number;
    borrowing_limit: number;
    is_restricted: boolean;
    restriction_reason: string | null;
  };
  summary: {
    currently_borrowed_count: number;
    pending_requests_count: number;
    overdue_count: number;
    outstanding_fines: number;
    borrowing_limit: number;
  };
  currently_borrowed: BorrowTransaction[];
  pending_requests: BorrowTransaction[];
  upcoming_due: BorrowTransaction[];
  overdue_alerts: BorrowTransaction[];
  history: BorrowTransaction[];
  recommended_books: any[];
  recently_added_books: any[];
}

export const StudentDashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [savedBooks, setSavedBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<DashboardData>('/api/student/dashboard'),
      apiFetch<Book[]>('/api/saved-books').catch(() => []),
    ])
      .then(([dash, saved]) => {
        setData(dash);
        setSavedBooks(saved);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 space-y-6">
        <div className="h-36 rounded-2xl bg-white border border-[#E7E0D3] animate-pulse" />
        <div className="h-64 rounded-2xl bg-white border border-[#E7E0D3] animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-sm text-[#52665E]">Unable to load student dashboard. Please sign in as a student.</p>
        <Link to="/auth" className="mt-3 inline-block px-4 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">
          Go to Sign In
        </Link>
      </div>
    );
  }

  const { student, summary } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Welcome Banner */}
      <div className="bg-[#064E3B] text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-[#C89B3C]/30 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C89B3C]/20 border border-[#C89B3C]/40 text-[#F6EBD0] text-xs font-semibold">
            {student.department_name} • Semester {student.semester}
          </div>
          <h1 className="mt-3 font-editorial text-2xl sm:text-3xl font-bold text-[#FAF7F2]">
            Welcome back, {student.full_name}
          </h1>
          <p className="mt-1 text-sm text-[#CBE7DC]">
            USN: <span className="font-tabular font-semibold">{student.usn}</span> • Borrowing Limit:{' '}
            <span className="font-tabular font-semibold">
              {summary.currently_borrowed_count + summary.pending_requests_count}/{summary.borrowing_limit}
            </span>{' '}
            slots used
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to={`/?department_id=${student.department_code ? '' : ''}`}
            className="px-4 py-2.5 rounded-xl bg-[#C89B3C] hover:bg-[#B88B2E] text-[#11221B] text-sm font-bold transition-colors"
          >
            Browse Catalogue
          </Link>
          <Link
            to="/profile"
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold border border-white/15 transition-colors"
          >
            Profile &amp; Fine Ledger
          </Link>
        </div>
      </div>

      {/* Overdue Alert Banner */}
      {data.overdue_alerts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-editorial font-bold text-red-900">
                Action Required: {data.overdue_alerts.length} Overdue Book{data.overdue_alerts.length > 1 ? 's' : ''}
              </h3>
              <ul className="mt-1 space-y-1 text-sm text-red-800">
                {data.overdue_alerts.map((tx) => (
                  <li key={tx.id}>
                    <span className="font-semibold">{tx.book.title}</span> — {tx.countdown_message}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <Link
            to="/profile"
            className="px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-semibold shrink-0"
          >
            View Fine Details
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#52665E]">
            <span>Currently Borrowed</span>
            <BookCheck className="w-4 h-4 text-[#065F46]" />
          </div>
          <div className="mt-2 font-tabular text-3xl font-bold text-[#11221B]">
            {summary.currently_borrowed_count}
          </div>
          <p className="mt-1 text-xs text-[#52665E]">Active shelf loans</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#52665E]">
            <span>Pending Requests</span>
            <Clock className="w-4 h-4 text-[#C89B3C]" />
          </div>
          <div className="mt-2 font-tabular text-3xl font-bold text-[#11221B]">
            {summary.pending_requests_count}
          </div>
          <p className="mt-1 text-xs text-[#52665E]">Awaiting approval/pickup</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#52665E]">
            <span>Upcoming Due</span>
            <CalendarClock className="w-4 h-4 text-[#065F46]" />
          </div>
          <div className="mt-2 font-tabular text-3xl font-bold text-[#11221B]">
            {data.upcoming_due.length}
          </div>
          <p className="mt-1 text-xs text-[#52665E]">Due within 5 days</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#52665E]">
            <span>Outstanding Fines</span>
            <IndianRupee className="w-4 h-4 text-red-600" />
          </div>
          <div className={`mt-2 font-tabular text-3xl font-bold ${summary.outstanding_fines > 0 ? 'text-red-700' : 'text-[#065F46]'}`}>
            ₹{summary.outstanding_fines}
          </div>
          <p className="mt-1 text-xs text-[#52665E]">₹10/day after due date</p>
        </div>
      </div>

      {/* Currently Borrowed with Countdowns */}
      <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-editorial text-xl font-bold text-[#11221B]">
            Currently Borrowed &amp; Return Countdowns
          </h2>
          <span className="text-xs text-[#52665E]">14-day default borrowing window</span>
        </div>

        {data.currently_borrowed.length === 0 ? (
          <div className="text-center py-8 text-sm text-[#52665E] bg-[#FAF7F2] rounded-xl border border-[#E7E0D3]">
            You have no currently borrowed books. Explore the catalogue to request a textbook.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.currently_borrowed.map((tx) => (
              <div
                key={tx.id}
                className={`p-4 rounded-xl border transition-all ${
                  tx.is_overdue
                    ? 'bg-red-50/70 border-red-200'
                    : tx.days_remaining !== null && tx.days_remaining <= 2
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-[#FAF7F2] border-[#E7E0D3]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/books/${tx.book.id}`} className="font-editorial font-bold text-base text-[#11221B] hover:text-[#064E3B]">
                      {tx.book.title}
                    </Link>
                    <p className="text-xs text-[#52665E]">
                      {tx.book.author} • Copy <span className="font-tabular font-semibold">{tx.copy?.copy_code}</span>
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      tx.is_overdue
                        ? 'bg-red-600 text-white'
                        : 'bg-[#064E3B] text-white'
                    }`}
                  >
                    {tx.is_overdue ? `${tx.overdue_days}d Overdue` : 'Active'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-lg bg-white border border-[#E7E0D3]">
                    <span className="text-[#52665E]">Issue Date:</span>{' '}
                    <span className="font-tabular font-semibold">
                      {tx.issue_date ? new Date(tx.issue_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-[#E7E0D3]">
                    <span className="text-[#52665E]">Due Date:</span>{' '}
                    <span className="font-tabular font-semibold">
                      {tx.due_date ? new Date(tx.due_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                    </span>
                  </div>
                </div>

                <div
                  className={`mt-3 p-2.5 rounded-lg text-xs font-semibold ${
                    tx.is_overdue
                      ? 'bg-red-100 text-red-900'
                      : 'bg-[#ECFDF5] text-[#064E3B]'
                  }`}
                >
                  {tx.countdown_message}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pending Requests */}
        {data.pending_requests.length > 0 && (
          <div className="mt-6 pt-5 border-t border-[#E7E0D3]">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-3">
              Pending Borrow Requests
            </h3>
            <div className="space-y-2">
              {data.pending_requests.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] flex items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <span className="font-semibold text-[#11221B]">{tx.book.title}</span>
                    <span className="text-xs text-[#52665E] ml-2">
                      Shelf {tx.book.shelf_number} • Copy {tx.copy?.copy_code}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#F6EBD0] text-[#11221B] text-xs font-semibold capitalize">
                    {tx.status === 'approved' ? 'Approved — Collect at Desk' : 'Pending Librarian Approval'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Recommended & Recently Added */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C89B3C]" /> Recommended for {student.department_code} Sem {student.semester}
            </h2>
          </div>
          <div className="space-y-2.5">
            {data.recommended_books.map((b) => (
              <Link
                key={b.id}
                to={`/books/${b.id}`}
                className="p-3 rounded-xl bg-[#FAF7F2] hover:bg-[#ECFDF5] border border-[#E7E0D3] flex items-center justify-between gap-3 transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold text-[#11221B]">{b.title}</div>
                  <div className="text-xs text-[#52665E]">
                    {b.author} • Sem {b.semester} • {b.subject}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-[#D7CFC0] text-xs font-tabular font-semibold text-[#065F46] shrink-0">
                  {b.available_copies} avail
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-editorial text-lg font-bold text-[#11221B]">Recently Added Textbooks</h2>
            <Link to="/" className="text-xs font-semibold text-[#064E3B] hover:underline">
              View All →
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.recently_added_books.map((b) => (
              <Link
                key={b.id}
                to={`/books/${b.id}`}
                className="p-3 rounded-xl bg-[#FAF7F2] hover:bg-[#ECFDF5] border border-[#E7E0D3] flex items-center justify-between gap-3 transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold text-[#11221B]">{b.title}</div>
                  <div className="text-xs text-[#52665E]">
                    {b.department_code} • {b.author}
                  </div>
                </div>
                <span className="text-xs font-tabular text-[#52665E] shrink-0">{b.shelf_number}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      {/* Saved Books & Borrowing History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
          <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2 mb-4">
            <Bookmark className="w-4 h-4 text-[#C89B3C]" /> Saved Books ({savedBooks.length})
          </h2>
          {savedBooks.length === 0 ? (
            <p className="text-xs text-[#52665E]">Bookmark textbooks from the catalogue for quick access.</p>
          ) : (
            <div className="space-y-2.5">
              {savedBooks.map((b) => (
                <Link
                  key={b.id}
                  to={`/books/${b.id}`}
                  className="block p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] hover:border-[#065F46]"
                >
                  <div className="text-sm font-semibold text-[#11221B]">{b.title}</div>
                  <div className="text-xs text-[#52665E] flex justify-between mt-0.5">
                    <span>{b.author}</span>
                    <span className="font-semibold text-[#065F46]">{b.available_copies} avail</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
          <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2 mb-4">
            <Receipt className="w-4 h-4 text-[#065F46]" /> Borrowing &amp; Return History
          </h2>
          {data.history.length === 0 ? (
            <p className="text-xs text-[#52665E]">No past returns yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E0D3] text-[#52665E] uppercase">
                    <th className="py-2 pr-3">Book</th>
                    <th className="py-2 pr-3">Returned</th>
                    <th className="py-2 pr-3">Receipt</th>
                    <th className="py-2">Fine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAE0]">
                  {data.history.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#11221B]">{h.book.title}</td>
                      <td className="py-2.5 pr-3 font-tabular text-[#52665E]">
                        {h.return_date
                          ? new Date(h.return_date).toLocaleDateString('en-IN')
                          : h.status}
                      </td>
                      <td className="py-2.5 pr-3 font-tabular text-[#52665E]">
                        {h.return_record?.receipt_number || '-'}
                      </td>
                      <td className="py-2.5 font-tabular font-semibold">
                        {h.current_fine_amount > 0 ? `₹${h.current_fine_amount}` : '₹0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
