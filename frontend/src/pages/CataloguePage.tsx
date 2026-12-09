import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { BookCoverArt } from '../components/BookCoverArt';
import { useAuth } from '../context/AuthContext';
import type { Book, Department } from '../types';

export const CataloguePage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [departmentId, setDepartmentId] = useState(searchParams.get('department_id') || '');
  const [semester, setSemester] = useState(searchParams.get('semester') || '');
  const [subject, setSubject] = useState(searchParams.get('subject') || '');
  const [author, setAuthor] = useState(searchParams.get('author') || '');
  const [publisher, setPublisher] = useState(searchParams.get('publisher') || '');
  const [edition, setEdition] = useState(searchParams.get('edition') || '');
  const [availability, setAvailability] = useState(searchParams.get('availability') || '');
  const [condition, setCondition] = useState(searchParams.get('condition') || '');

  useEffect(() => {
    apiFetch<Department[]>('/api/departments').then(setDepartments).catch(() => {});
  }, []);

  const subjectOptions = useMemo(() => {
    if (departmentId) {
      const dept = departments.find((d) => String(d.id) === departmentId);
      return dept ? dept.subjects : [];
    }
    return Array.from(new Set(departments.flatMap((d) => d.subjects))).sort();
  }, [departments, departmentId]);

  const fetchBooks = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (departmentId) params.set('department_id', departmentId);
      if (semester) params.set('semester', semester);
      if (subject) params.set('subject', subject);
      if (author.trim()) params.set('author', author.trim());
      if (publisher.trim()) params.set('publisher', publisher.trim());
      if (edition.trim()) params.set('edition', edition.trim());
      if (availability) params.set('availability', availability);
      if (condition) params.set('condition', condition);

      const list = await apiFetch<Book[]>(`/api/books?${params.toString()}`);
      setBooks(list);
    } catch {
      setBooks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchBooks, 180);
    return () => clearTimeout(timer);
  }, [search, departmentId, semester, subject, author, publisher, edition, availability, condition, user]);

  const resetFilters = () => {
    setSearch('');
    setDepartmentId('');
    setSemester('');
    setSubject('');
    setAuthor('');
    setPublisher('');
    setEdition('');
    setAvailability('');
    setCondition('');
    setSearchParams({});
  };

  const toggleSave = async (e: React.MouseEvent, bookId: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user || user.role !== 'student') return;
    try {
      const res = await apiFetch<{ saved: boolean }>(`/api/books/${bookId}/save`, { method: 'POST' });
      setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, is_saved: res.saved } : b)));
    } catch {
      // ignore
    }
  };

  return (
    <div className="pb-16">
      {/* Hero Discovery Header */}
      <section className="bg-[#064E3B] text-white border-b border-[#C89B3C]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C89B3C]/20 border border-[#C89B3C]/40 text-[#F6EBD0] text-xs font-semibold mb-3">
              <Sparkles className="w-3.5 h-3.5" /> Engineering Digital Library • 10 Branches • Semesters 1–8
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#FAF7F2] leading-tight">
              Discover Engineering Textbooks Across Every Department
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[#CBE7DC]">
              Find semester textbooks in seconds, reserve available shelf copies, track automatic 14-day return schedules, and exchange books across branches.
            </p>
          </div>

          {/* Search Bar */}
          <div className="mt-6 bg-white rounded-2xl p-2 shadow-xl border border-[#C89B3C]/30 flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex items-center gap-2.5 px-3">
              <Search className="w-5 h-5 text-[#065F46] shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by textbook title, author, ISBN, or subject (e.g. Operating Systems, Silberschatz)..."
                className="w-full py-2.5 text-sm text-[#11221B] placeholder:text-[#7B8F86] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAdvanced((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${
                  showAdvanced
                    ? 'bg-[#ECFDF5] border-[#065F46] text-[#064E3B]'
                    : 'bg-[#FAF7F2] border-[#E2D9C8] text-[#11221B] hover:bg-[#F2ECE1]'
                }`}
              >
                <Filter className="w-4 h-4" /> Filters
              </button>
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#52665E] hover:bg-[#FAF7F2]"
                title="Reset filters"
              >
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
            </div>
          </div>

          {/* Department Quick Pills */}
          <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => { setDepartmentId(''); setSubject(''); }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                departmentId === ''
                  ? 'bg-[#C89B3C] text-[#11221B]'
                  : 'bg-[#043927] text-[#CBE7DC] hover:bg-[#065F46]'
              }`}
            >
              All Branches
            </button>
            {departments.map((d) => (
              <button
                key={d.id}
                onClick={() => { setDepartmentId(String(d.id)); setSubject(''); }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  departmentId === String(d.id)
                    ? 'bg-[#C89B3C] text-[#11221B]'
                    : 'bg-[#043927] text-[#CBE7DC] hover:bg-[#065F46]'
                }`}
              >
                {d.code} ({d.book_count})
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-6">
        {/* Filter Bar */}
        <div className="bg-white rounded-2xl border border-[#E7E0D3] p-4 shadow-sm mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={departmentId}
              onChange={(e) => { setDepartmentId(e.target.value); setSubject(''); }}
              className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
            >
              <option value="">All Departments (10)</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>

            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
            >
              <option value="">All Semesters (1–8)</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>
                  Semester {s}
                </option>
              ))}
            </select>

            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
            >
              <option value="">All Subjects</option>
              {subjectOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
            >
              <option value="">Any Availability</option>
              <option value="available">Available Now</option>
              <option value="unavailable">Currently Unavailable</option>
            </select>
          </div>

          {showAdvanced && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-[#E7E0D3]">
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Filter by Author..."
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
              />
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="Filter by Publication / Publisher..."
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
              />
              <input
                type="text"
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
                placeholder="Filter by Edition..."
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
              />
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm focus:outline-none focus:border-[#064E3B]"
              >
                <option value="">Any Book Condition</option>
                <option value="New">New</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
              </select>
            </div>
          )}
        </div>

        {/* Result Header */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-[#52665E]">
            Showing <span className="font-semibold text-[#11221B] font-tabular">{books.length}</span> textbook{books.length === 1 ? '' : 's'}
          </p>
        </div>

        {/* Book Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-80 rounded-2xl bg-white border border-[#E7E0D3] animate-pulse" />
            ))}
          </div>
        ) : books.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E7E0D3] p-12 text-center shadow-sm">
            <BookOpen className="w-12 h-12 mx-auto text-[#C89B3C] mb-3" />
            <h3 className="font-editorial text-xl font-semibold text-[#11221B]">No matching textbooks found</h3>
            <p className="text-sm text-[#52665E] mt-1 max-w-md mx-auto">
              Try clearing one of your department, semester, or availability filters, or explore student-donated books in the Book Exchange.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold"
              >
                Clear All Filters
              </button>
              <Link
                to="/exchange"
                className="px-4 py-2 rounded-xl bg-[#FAF7F2] border border-[#D7CFC0] text-[#11221B] text-sm font-semibold"
              >
                Browse Book Exchange
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {books.map((book, idx) => (
              <motion.div
                key={book.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.02, 0.25) }}
              >
                <Link
                  to={`/books/${book.id}`}
                  className="group block h-full bg-white rounded-2xl border border-[#E7E0D3] overflow-hidden hover:border-[#065F46] hover:shadow-lg transition-all flex flex-col"
                >
                  <div className="relative h-44 w-full overflow-hidden">
                    <BookCoverArt
                      title={book.title}
                      author={book.author}
                      departmentCode={book.department_code}
                      subject={book.subject}
                      semester={book.semester}
                      coverImageUrl={book.cover_image_url}
                      accentColor={book.accent_color}
                    />
                    {user?.role === 'student' && (
                      <button
                        onClick={(e) => toggleSave(e, book.id)}
                        className={`absolute top-2.5 right-2.5 p-2 rounded-full backdrop-blur-sm border transition-colors ${
                          book.is_saved
                            ? 'bg-[#C89B3C] text-[#11221B] border-[#C89B3C]'
                            : 'bg-black/35 text-white border-white/25 hover:bg-black/55'
                        }`}
                        title={book.is_saved ? 'Saved in bookmarks' : 'Save book'}
                      >
                        <Bookmark className="w-3.5 h-3.5" fill={book.is_saved ? 'currentColor' : 'none'} />
                      </button>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#065F46]">
                      <span>{book.department_code} • Sem {book.semester}</span>
                      <span className="font-tabular text-[#52665E]">{book.shelf_number}</span>
                    </div>

                    <h3 className="mt-1.5 font-editorial font-semibold text-base text-[#11221B] group-hover:text-[#064E3B] line-clamp-2">
                      {book.title}
                    </h3>
                    <p className="text-xs text-[#52665E] mt-0.5 line-clamp-1">{book.author}</p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#FAF7F2] border border-[#E7E0D3] text-[11px] text-[#3E524A]">
                        {book.subject}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#FAF7F2] border border-[#E7E0D3] text-[11px] text-[#52665E]">
                        {book.edition || 'Edition unverified'}
                      </span>
                    </div>

                    <div className="mt-auto pt-3.5 border-t border-[#F0EAE0] flex items-center justify-between">
                      {book.available_copies > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Available ({book.available_copies}/{book.total_copies})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <XCircle className="w-3.5 h-3.5" />
                          0 of {book.total_copies} left
                        </span>
                      )}
                      <span className="text-xs font-semibold text-[#064E3B] group-hover:translate-x-0.5 transition-transform">
                        View →
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
