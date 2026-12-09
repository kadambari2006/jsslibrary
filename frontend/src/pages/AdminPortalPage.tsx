import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Edit3,
  Gift,
  IndianRupee,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { AdminChartsAndDemo, type AdminDashboardPayload } from '../components/admin/AdminChartsAndDemo';
import { useAuth } from '../context/AuthContext';
import type {
  Book,
  BorrowTransaction,
  Department,
  Donation,
  ExchangeRequest,
  FineRecord,
  SystemSettings,
} from '../types';

type AdminTab = 'overview' | 'borrowing' | 'fines' | 'catalogue' | 'exchange' | 'students' | 'settings';

export const AdminPortalPage: React.FC = () => {
  const { user, refreshNotifications } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [txs, setTxs] = useState<BorrowTransaction[]>([]);
  const [unresolvedReturns, setUnresolvedReturns] = useState<any[]>([]);
  const [fines, setFines] = useState<FineRecord[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [exchanges, setExchanges] = useState<ExchangeRequest[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const [txFilter, setTxFilter] = useState<string>('all');
  const [simBusy, setSimBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Modals
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [showAddBook, setShowAddBook] = useState(false);
  const [returnTarget, setReturnTarget] = useState<BorrowTransaction | null>(null);
  const [returnCondition, setReturnCondition] = useState<'Good' | 'Damaged' | 'Lost'>('Good');
  const [returnNotes, setReturnNotes] = useState('');

  const [payTarget, setPayTarget] = useState<FineRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');

  const [waiveTarget, setWaiveTarget] = useState<FineRecord | null>(null);
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveReason, setWaiveReason] = useState('');

  // New book form
  const [nbTitle, setNbTitle] = useState('');
  const [nbAuthor, setNbAuthor] = useState('');
  const [nbDeptId, setNbDeptId] = useState<number>(1);
  const [nbSem, setNbSem] = useState<number>(3);
  const [nbSubject, setNbSubject] = useState('');
  const [nbDesc, setNbDesc] = useState('');
  const [nbShelf, setNbShelf] = useState('');
  const [nbCopies, setNbCopies] = useState<number>(2);
  const [nbIsbn, setNbIsbn] = useState('');
  const [nbPub, setNbPub] = useState('');
  const [nbEd, setNbEd] = useState('');
  const [nbYear, setNbYear] = useState('');

  const loadAll = async () => {
    try {
      const [dash, txList, unres, fineList, bookList, deptList, donList, exList, studList, cfg] = await Promise.all([
        apiFetch<AdminDashboardPayload>('/api/admin/dashboard'),
        apiFetch<BorrowTransaction[]>(`/api/borrow/transactions${txFilter === 'overdue' ? '?overdue_only=true' : txFilter !== 'all' ? `?status=${txFilter}` : ''}`),
        apiFetch<any[]>('/api/returns/unresolved'),
        apiFetch<FineRecord[]>('/api/fines'),
        apiFetch<Book[]>('/api/books'),
        apiFetch<Department[]>('/api/departments'),
        apiFetch<Donation[]>('/api/donations'),
        apiFetch<ExchangeRequest[]>('/api/exchanges'),
        apiFetch<any[]>('/api/admin/students'),
        apiFetch<SystemSettings>('/api/admin/settings'),
      ]);
      setDashboard(dash);
      setTxs(txList);
      setUnresolvedReturns(unres);
      setFines(fineList);
      setBooks(bookList);
      setDepartments(deptList);
      if (deptList.length > 0 && nbDeptId === 1) setNbDeptId(deptList[0].id);
      setDonations(donList);
      setExchanges(exList);
      setStudents(studList);
      setSettings(cfg);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  useEffect(() => {
    if (user && (user.role === 'librarian' || user.role === 'admin')) {
      loadAll();
    }
  }, [user, txFilter]);

  if (!user || (user.role !== 'librarian' && user.role !== 'admin')) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <ShieldCheck className="w-12 h-12 mx-auto text-[#C89B3C] mb-3" />
        <h2 className="font-editorial text-2xl font-bold">Librarian &amp; Admin Access Required</h2>
        <p className="text-sm text-[#52665E] mt-1">
          Please sign in with a Librarian or Administrator account to manage library operations.
        </p>
      </div>
    );
  }

  const notifyOk = (msg: string) => {
    setBanner({ type: 'ok', msg });
    loadAll();
    refreshNotifications();
  };

  const handleSimulate = async (action: string) => {
    setSimBusy(action);
    setBanner(null);
    try {
      const res = await apiFetch<{ message: string }>(`/api/demo/simulate/${action}`, { method: 'POST' });
      notifyOk(res.message);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    } finally {
      setSimBusy(null);
    }
  };

  const handleApprove = async (txId: number) => {
    try {
      await apiFetch(`/api/borrow/${txId}/approve`, { method: 'POST' });
      notifyOk(`Borrow request #${txId} approved.`);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleIssue = async (txId: number) => {
    try {
      await apiFetch(`/api/borrow/${txId}/issue`, { method: 'POST', body: JSON.stringify({}) });
      notifyOk(`Book issued for transaction #${txId} with automatic 14-day due date & confirmation message.`);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleReject = async (txId: number) => {
    const reason = window.prompt('Enter reason for declining borrow request:', 'Requested copy reserved for syllabus exam.');
    if (!reason) return;
    try {
      await apiFetch(`/api/borrow/${txId}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
      notifyOk(`Borrow request #${txId} declined.`);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/borrow/${returnTarget.id}/return`, {
        method: 'POST',
        body: JSON.stringify({ condition_on_return: returnCondition, resolution_notes: returnNotes || null }),
      });
      setReturnTarget(null);
      setReturnCondition('Good');
      setReturnNotes('');
      notifyOk(res.message);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleResolveReturn = async (returnId: number, statusChoice: string) => {
    const notes = window.prompt('Enter administrative resolution notes:', 'Repaired binding and verified pages.');
    if (!notes) return;
    try {
      await apiFetch(`/api/returns/${returnId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolution_status: statusChoice, resolution_notes: notes }),
      });
      notifyOk('Damaged/lost return issue resolved.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handlePayFine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await apiFetch(`/api/fines/${payTarget.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payAmount), payment_method: payMethod }),
      });
      setPayTarget(null);
      setPayAmount('');
      notifyOk('Fine payment recorded.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleWaiveFine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waiveTarget) return;
    try {
      await apiFetch(`/api/fines/${waiveTarget.id}/waive`, {
        method: 'POST',
        body: JSON.stringify({ waive_amount: Number(waiveAmount), reason: waiveReason }),
      });
      setWaiveTarget(null);
      setWaiveAmount('');
      setWaiveReason('');
      notifyOk('Fine waived/adjusted with recorded reason.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/books', {
        method: 'POST',
        body: JSON.stringify({
          title: nbTitle,
          author: nbAuthor,
          department_id: nbDeptId,
          semester: nbSem,
          subject: nbSubject,
          description: nbDesc,
          shelf_number: nbShelf,
          initial_copies: nbCopies,
          isbn: nbIsbn || null,
          publisher: nbPub || null,
          edition: nbEd || null,
          publication_year: nbYear ? Number(nbYear) : null,
          metadata_verified: Boolean(nbIsbn && nbPub && nbYear),
        }),
      });
      setShowAddBook(false);
      setNbTitle('');
      setNbAuthor('');
      setNbSubject('');
      setNbDesc('');
      setNbShelf('');
      setNbIsbn('');
      setNbPub('');
      setNbEd('');
      setNbYear('');
      notifyOk('New textbook added to library catalogue.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleSaveBookEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook) return;
    try {
      await apiFetch(`/api/books/${editingBook.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editingBook.title,
          author: editingBook.author,
          isbn: editingBook.isbn || null,
          publisher: editingBook.publisher || null,
          edition: editingBook.edition || null,
          publication_year: editingBook.publication_year || null,
          shelf_number: editingBook.shelf_number,
          cover_image_url: editingBook.cover_image_url || null,
          metadata_verified: editingBook.metadata_verified,
        }),
      });
      setEditingBook(null);
      notifyOk('Book bibliographic metadata updated.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleDeleteBook = async (bookId: number) => {
    if (!window.confirm('Remove this book from the catalogue?')) return;
    try {
      await apiFetch(`/api/books/${bookId}`, { method: 'DELETE' });
      notifyOk('Book removed from catalogue.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleReviewDonation = async (donId: number, action: 'approve' | 'reject' | 'add_to_inventory') => {
    try {
      await apiFetch(`/api/donations/${donId}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, review_notes: `Processed via Librarian Portal (${action}).` }),
      });
      notifyOk(`Donation #${donId} processed (${action}).`);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleReviewExchange = async (exId: number, statusChoice: string) => {
    try {
      await apiFetch(`/api/exchanges/${exId}/review`, {
        method: 'POST',
        body: JSON.stringify({ status: statusChoice, review_notes: `Marked ${statusChoice} by librarian.` }),
      });
      notifyOk(`Exchange request #${exId} updated to ${statusChoice}.`);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleToggleStudentRestrict = async (s: any) => {
    try {
      await apiFetch(`/api/admin/students/${s.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          is_restricted: !s.is_restricted,
          restriction_reason: !s.is_restricted ? 'Restricted by librarian desk' : null,
        }),
      });
      notifyOk(`Updated borrowing status for ${s.full_name}.`);
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await apiFetch<SystemSettings>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          default_borrowing_days: settings.default_borrowing_days,
          daily_fine_rate: settings.daily_fine_rate,
          default_borrowing_limit: settings.default_borrowing_limit,
          email_enabled: settings.email_enabled,
          smtp_host: settings.smtp_host,
          smtp_port: settings.smtp_port,
          smtp_user: settings.smtp_user,
          smtp_from: settings.smtp_from,
          sms_enabled: settings.sms_enabled,
          sms_provider_url: settings.sms_provider_url,
          sms_sender_id: settings.sms_sender_id,
        }),
      });
      setSettings(updated);
      notifyOk('Library rules and notification provider settings saved.');
    } catch (err: any) {
      setBanner({ type: 'err', msg: err.message });
    }
  };

  const tabs: { id: AdminTab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Analytics & Demo', icon: BarChart3 },
    { id: 'borrowing', label: 'Borrow & Returns', icon: RefreshCw },
    { id: 'fines', label: 'Fines & Payments', icon: IndianRupee },
    { id: 'catalogue', label: 'Catalogue Manager', icon: BookOpen },
    { id: 'exchange', label: 'Donations & Exchanges', icon: Gift },
    { id: 'students', label: 'Students', icon: Users },
    { id: 'settings', label: 'Rules & Providers', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#065F46]">
            {user.role === 'admin' ? 'Administrator Portal' : 'Librarian Operations Desk'}
          </span>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#11221B]">
            BookBridge Command Centre
          </h1>
        </div>
        <button
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D7CFC0] text-xs font-semibold hover:bg-[#FAF7F2] self-start"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Data
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#E7E0D3]">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[#064E3B] text-white'
                  : 'bg-white/70 text-[#52665E] hover:bg-white hover:text-[#11221B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center justify-between ${
            banner.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#065F46]/30 text-[#064E3B]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{banner.msg}</span>
          <button onClick={() => setBanner(null)} className="text-xs underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'overview' && dashboard && (
        <AdminChartsAndDemo dashboard={dashboard} simBusy={simBusy} onSimulate={handleSimulate} />
      )}

      {/* BORROWING & RETURNS TAB */}
      {tab === 'borrowing' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="font-editorial text-lg font-bold">Borrow Requests, Issued &amp; Returns</h2>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'pending', 'approved', 'issued', 'overdue', 'returned'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setTxFilter(f)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                      txFilter === f ? 'bg-[#064E3B] text-white' : 'bg-[#FAF7F2] text-[#52665E]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E7E0D3] text-[#52665E] uppercase">
                    <th className="py-2.5 pr-3">ID / Student</th>
                    <th className="py-2.5 pr-3">Book &amp; Copy</th>
                    <th className="py-2.5 pr-3">Dates</th>
                    <th className="py-2.5 pr-3">Status / Fine</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EAE0]">
                  {txs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#11221B]">{tx.student.full_name}</div>
                        <div className="font-tabular text-[#52665E]">
                          #{tx.id} • {tx.student.usn} ({tx.student.department_code})
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-medium text-[#11221B]">{tx.book.title}</div>
                        <div className="font-tabular text-[#52665E]">
                          Copy: {tx.copy?.copy_code || '-'} • Shelf {tx.book.shelf_number}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-tabular text-[#52665E]">
                        <div>Issue: {tx.issue_date ? new Date(tx.issue_date).toLocaleDateString('en-IN') : '-'}</div>
                        <div>Due: {tx.due_date ? new Date(tx.due_date).toLocaleDateString('en-IN') : '-'}</div>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full font-semibold uppercase ${
                            tx.is_overdue
                              ? 'bg-red-100 text-red-800'
                              : tx.status === 'issued'
                              ? 'bg-[#ECFDF5] text-[#065F46]'
                              : tx.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {tx.is_overdue ? `Overdue ${tx.overdue_days}d` : tx.status}
                        </span>
                        {tx.current_fine_amount > 0 && (
                          <div className="mt-1 font-tabular font-bold text-red-700">₹{tx.current_fine_amount}</div>
                        )}
                      </td>
                      <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                        {tx.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApprove(tx.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#064E3B] font-semibold hover:bg-[#D1FAE5]"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleIssue(tx.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#064E3B] text-white font-semibold hover:bg-[#065F46]"
                            >
                              Issue Now
                            </button>
                            <button
                              onClick={() => handleReject(tx.id)}
                              className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold hover:bg-red-100"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {tx.status === 'approved' && (
                          <button
                            onClick={() => handleIssue(tx.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#064E3B] text-white font-semibold"
                          >
                            Issue Book
                          </button>
                        )}
                        {tx.status === 'issued' && (
                          <button
                            onClick={() => setReturnTarget(tx)}
                            className="px-2.5 py-1 rounded-lg bg-[#C89B3C] text-[#11221B] font-bold hover:bg-[#B88B2E]"
                          >
                            Process Return
                          </button>
                        )}
                        {tx.return_record && (
                          <span className="font-tabular text-[11px] text-[#52665E]">
                            {tx.return_record.receipt_number}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Damaged / Lost Resolution Queue */}
          {unresolvedReturns.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
              <h3 className="font-editorial text-lg font-bold text-amber-950 mb-3">
                Damaged / Lost Return Resolution Queue ({unresolvedReturns.length})
              </h3>
              <div className="space-y-2.5">
                {unresolvedReturns.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white p-3.5 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#11221B]">
                        {r.book_title} — {r.student_name} ({r.student_usn})
                      </div>
                      <div className="text-[#52665E]">
                        Receipt {r.receipt_number} • Condition: <span className="font-bold text-red-700">{r.condition_on_return}</span> • Status: {r.resolution_status}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {r.condition_on_return === 'Damaged' && (
                        <button
                          onClick={() => handleResolveReturn(r.id, 'repaired_restored')}
                          className="px-3 py-1.5 rounded-lg bg-[#064E3B] text-white font-semibold"
                        >
                          Mark Repaired &amp; Restore
                        </button>
                      )}
                      <button
                        onClick={() => handleResolveReturn(r.id, 'resolved')}
                        className="px-3 py-1.5 rounded-lg bg-[#C89B3C] text-[#11221B] font-semibold"
                      >
                        Close Settlement
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* FINES TAB */}
      {tab === 'fines' && (
        <div className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div>
              <h2 className="font-editorial text-lg font-bold">Fine Management &amp; Payment Ledger</h2>
              <p className="text-xs text-[#52665E]">
                Daily ₹10/day rate (configurable). Fines start the day after due date and stop upon book return.
              </p>
            </div>
            <button
              onClick={() => handleSimulate('calculate_fines')}
              className="px-3.5 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold"
            >
              Run Daily Fine Check Now
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E0D3] text-[#52665E] uppercase">
                  <th className="py-2 pr-3">Student</th>
                  <th className="py-2 pr-3">Book</th>
                  <th className="py-2 pr-3">Days × Rate</th>
                  <th className="py-2 pr-3">Total / Paid / Waived</th>
                  <th className="py-2 pr-3">Remaining</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {fines.map((f) => (
                  <tr key={f.id}>
                    <td className="py-3 pr-3">
                      <div className="font-semibold">{f.student.full_name}</div>
                      <div className="font-tabular text-[#52665E]">{f.student.usn}</div>
                    </td>
                    <td className="py-3 pr-3 font-medium">{f.book_title}</td>
                    <td className="py-3 pr-3 font-tabular">
                      {f.overdue_days}d × ₹{f.daily_rate}
                    </td>
                    <td className="py-3 pr-3 font-tabular">
                      ₹{f.amount} / ₹{f.paid_amount} / ₹{f.waived_amount}
                    </td>
                    <td className="py-3 pr-3 font-tabular font-bold">
                      <span className={f.remaining_amount > 0 ? 'text-red-700' : 'text-[#065F46]'}>
                        ₹{f.remaining_amount} ({f.status})
                      </span>
                    </td>
                    <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                      {f.remaining_amount > 0 && (
                        <>
                          <button
                            onClick={() => {
                              setPayTarget(f);
                              setPayAmount(String(f.remaining_amount));
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#064E3B] text-white font-semibold"
                          >
                            Record Payment
                          </button>
                          <button
                            onClick={() => {
                              setWaiveTarget(f);
                              setWaiveAmount(String(f.remaining_amount));
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#F6EBD0] text-[#11221B] font-semibold"
                          >
                            Waive / Adjust
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CATALOGUE TAB */}
      {tab === 'catalogue' && (
        <div className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div>
              <h2 className="font-editorial text-lg font-bold">Catalogue &amp; Bibliographic Verification ({books.length} Titles)</h2>
              <p className="text-xs text-[#52665E]">
                Add new books, verify missing ISBNs/editions/years/cover images, or remove unused entries.
              </p>
            </div>
            <button
              onClick={() => setShowAddBook(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" /> Add New Book
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E0D3] text-[#52665E] uppercase">
                  <th className="py-2 pr-3">Title &amp; Author</th>
                  <th className="py-2 pr-3">Branch / Sem</th>
                  <th className="py-2 pr-3">ISBN / Edition</th>
                  <th className="py-2 pr-3">Shelf / Copies</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {books.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#11221B]">{b.title}</div>
                      <div className="text-[#52665E]">{b.author}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      {b.department_code} • Sem {b.semester}
                      <div className="text-[#52665E]">{b.subject}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-tabular">{b.isbn || 'ISBN unverified'}</div>
                      <div className="text-[#52665E]">
                        {b.edition || 'Edition unverified'} • {b.metadata_verified ? 'Verified ✓' : 'Needs Review'}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-tabular">
                      {b.shelf_number} • {b.available_copies}/{b.total_copies}
                    </td>
                    <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => setEditingBook({ ...b })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF7F2] border border-[#D7CFC0] font-semibold hover:bg-[#ECFDF5]"
                      >
                        <Edit3 className="w-3 h-3" /> Edit / Verify
                      </button>
                      <button
                        onClick={() => handleDeleteBook(b.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold hover:bg-red-100"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DONATIONS & EXCHANGES TAB */}
      {tab === 'exchange' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm">
            <h2 className="font-editorial text-lg font-bold mb-4 flex items-center gap-2">
              <Gift className="w-4 h-4 text-[#C89B3C]" /> Book Donations Verification ({donations.length})
            </h2>
            <div className="space-y-3">
              {donations.map((d) => (
                <div key={d.id} className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-[#11221B]">{d.title}</div>
                      <div className="text-[#52665E]">
                        {d.author} • {d.department_code} • Condition: {d.condition}
                      </div>
                      <div className="text-[#52665E]">Donor: {d.donor_name} ({d.donor_email})</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#D7CFC0] font-semibold uppercase">
                      {d.status}
                    </span>
                  </div>
                  {d.status === 'pending' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        onClick={() => handleReviewDonation(d.id, 'approve')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#064E3B] text-white font-semibold"
                      >
                        <CheckCircle2 className="w-3 h-3" /> Approve for Exchange
                      </button>
                      <button
                        onClick={() => handleReviewDonation(d.id, 'add_to_inventory')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C89B3C] text-[#11221B] font-semibold"
                      >
                        Verify &amp; Add to Library Inventory
                      </button>
                      <button
                        onClick={() => handleReviewDonation(d.id, 'reject')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold"
                      >
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm">
            <h2 className="font-editorial text-lg font-bold mb-4 flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#065F46]" /> Exchange Requests ({exchanges.length})
            </h2>
            <div className="space-y-3">
              {exchanges.map((ex) => (
                <div key={ex.id} className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-[#11221B]">
                        {ex.requester_name} ({ex.requester_usn})
                      </div>
                      <div className="text-[#52665E]">
                        Offered: <strong>{ex.offered_book_title}</strong> ({ex.offered_book_condition}) → Requested:{' '}
                        <strong>{ex.target_donation?.title}</strong>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-[#D7CFC0] font-semibold uppercase">
                      {ex.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ex.status === 'pending' && (
                      <>
                        <button
                          onClick={() => handleReviewExchange(ex.id, 'approved')}
                          className="px-2.5 py-1 rounded-lg bg-[#064E3B] text-white font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReviewExchange(ex.id, 'rejected')}
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-semibold"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {ex.status === 'approved' && (
                      <button
                        onClick={() => handleReviewExchange(ex.id, 'completed')}
                        className="px-2.5 py-1 rounded-lg bg-[#C89B3C] text-[#11221B] font-semibold"
                      >
                        Mark Completed
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STUDENTS TAB */}
      {tab === 'students' && (
        <div className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm">
          <h2 className="font-editorial text-lg font-bold mb-4">Registered Students ({students.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E0D3] text-[#52665E] uppercase">
                  <th className="py-2 pr-3">Name &amp; USN</th>
                  <th className="py-2 pr-3">Branch / Sem</th>
                  <th className="py-2 pr-3">Active / Limit</th>
                  <th className="py-2 pr-3">Fines</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAE0]">
                {students.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#11221B]">{s.full_name}</div>
                      <div className="font-tabular text-[#52665E]">{s.usn} • {s.email}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      {s.department_code} • Sem {s.semester}
                    </td>
                    <td className="py-2.5 pr-3 font-tabular">
                      {s.active_borrows} / {s.borrowing_limit}
                    </td>
                    <td className="py-2.5 pr-3 font-tabular font-semibold">₹{s.outstanding_fines}</td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => handleToggleStudentRestrict(s)}
                        className={`px-3 py-1 rounded-lg font-semibold ${
                          s.is_restricted
                            ? 'bg-red-100 text-red-800'
                            : 'bg-[#ECFDF5] text-[#065F46]'
                        }`}
                      >
                        {s.is_restricted ? 'Restricted (Unblock)' : 'Active (Restrict)'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === 'settings' && settings && (
        <form onSubmit={handleSaveSettings} className="max-w-3xl bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm space-y-5">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#11221B]">Library Policy &amp; Notification Providers</h2>
            <p className="text-xs text-[#52665E] mt-1">
              Configure borrowing periods, daily overdue fine rates, and optional SMTP/SMS providers. When external providers are unconfigured, BookBridge uses its in-app Notification Centre and Demo Simulator without faking external delivery.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#52665E] mb-1">Default Borrowing Days</label>
              <input
                type="number"
                value={settings.default_borrowing_days}
                onChange={(e) => setSettings({ ...settings, default_borrowing_days: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] font-tabular text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52665E] mb-1">Daily Fine Rate (₹/day)</label>
              <input
                type="number"
                value={settings.daily_fine_rate}
                onChange={(e) => setSettings({ ...settings, daily_fine_rate: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] font-tabular text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52665E] mb-1">Student Borrowing Limit</label>
              <input
                type="number"
                value={settings.default_borrowing_limit}
                onChange={(e) => setSettings({ ...settings, default_borrowing_limit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] font-tabular text-sm"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E7E0D3] space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-sm">Email (SMTP) Integration</label>
              <input
                type="checkbox"
                checked={settings.email_enabled}
                onChange={(e) => setSettings({ ...settings, email_enabled: e.target.checked })}
                className="w-4 h-4 accent-[#064E3B]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={settings.smtp_host}
                onChange={(e) => setSettings({ ...settings, smtp_host: e.target.value })}
                placeholder="SMTP Host (e.g. smtp.gmail.com)"
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-xs"
              />
              <input
                type="number"
                value={settings.smtp_port}
                onChange={(e) => setSettings({ ...settings, smtp_port: Number(e.target.value) })}
                placeholder="Port (587)"
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-xs"
              />
              <input
                value={settings.smtp_user}
                onChange={(e) => setSettings({ ...settings, smtp_user: e.target.value })}
                placeholder="SMTP Username"
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-xs"
              />
            </div>
            <p className="text-[11px] text-[#52665E]">
              Status: {settings.email_credentials_configured ? 'SMTP host configured (password via SMTP_PASSWORD env)' : 'Unconfigured — Email Simulator active'}
            </p>
          </div>

          <div className="pt-4 border-t border-[#E7E0D3] space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-sm">SMS Gateway Integration</label>
              <input
                type="checkbox"
                checked={settings.sms_enabled}
                onChange={(e) => setSettings({ ...settings, sms_enabled: e.target.checked })}
                className="w-4 h-4 accent-[#064E3B]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={settings.sms_provider_url}
                onChange={(e) => setSettings({ ...settings, sms_provider_url: e.target.value })}
                placeholder="SMS Provider Webhook URL"
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-xs"
              />
              <input
                value={settings.sms_sender_id}
                onChange={(e) => setSettings({ ...settings, sms_sender_id: e.target.value })}
                placeholder="Sender ID (BKBRDG)"
                className="px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-xs"
              />
            </div>
            <p className="text-[11px] text-[#52665E]">
              Status: {settings.sms_credentials_configured ? 'Provider URL set (API key via SMS_API_KEY env)' : 'Unconfigured — SMS Simulator active'}
            </p>
          </div>

          <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">
            Save Configuration
          </button>
        </form>
      )}

      {/* RETURN MODAL */}
      {returnTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmReturn} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-[#E7E0D3] shadow-2xl">
            <h3 className="font-editorial text-xl font-bold">Process Return: {returnTarget.book.title}</h3>
            <p className="text-xs text-[#52665E]">
              Student: {returnTarget.student.full_name} ({returnTarget.student.usn}) • Current Fine: ₹{returnTarget.current_fine_amount}
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#52665E] mb-1">Book Condition on Return</label>
              <select
                value={returnCondition}
                onChange={(e) => setReturnCondition(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
              >
                <option value="Good">Good (Restores to available inventory)</option>
                <option value="Damaged">Damaged (Opens damage review workflow)</option>
                <option value="Lost">Lost (Opens loss settlement workflow)</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              placeholder="Optional return inspection notes..."
              className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReturnTarget(null)} className="px-4 py-2 rounded-xl border border-[#D7CFC0] text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">
                Complete Return &amp; Issue Receipt
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FINE PAYMENT MODAL */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form onSubmit={handlePayFine} className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-editorial text-xl font-bold">Record Fine Payment</h3>
            <p className="text-xs text-[#52665E]">
              {payTarget.student.full_name} • Balance: ₹{payTarget.remaining_amount}
            </p>
            <input
              type="number"
              step="0.5"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] font-tabular text-sm"
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
            >
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayTarget(null)} className="px-4 py-2 rounded-xl border border-[#D7CFC0] text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FINE WAIVE MODAL */}
      {waiveTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <form onSubmit={handleWaiveFine} className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-editorial text-xl font-bold">Waive / Adjust Fine</h3>
            <p className="text-xs text-[#52665E]">
              {waiveTarget.student.full_name} • Remaining: ₹{waiveTarget.remaining_amount}
            </p>
            <input
              type="number"
              step="0.5"
              required
              value={waiveAmount}
              onChange={(e) => setWaiveAmount(e.target.value)}
              placeholder="Waive amount (₹)"
              className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] font-tabular text-sm"
            />
            <textarea
              required
              rows={2}
              value={waiveReason}
              onChange={(e) => setWaiveReason(e.target.value)}
              placeholder="Mandatory reason for waiver / adjustment..."
              className="w-full px-3 py-2 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setWaiveTarget(null)} className="px-4 py-2 rounded-xl border border-[#D7CFC0] text-sm">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#C89B3C] text-[#11221B] text-sm font-bold">
                Confirm Waiver
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ADD BOOK MODAL */}
      {showAddBook && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleCreateBook} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl my-8">
            <h3 className="font-editorial text-xl font-bold">Add Textbook to Catalogue</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <input required value={nbTitle} onChange={(e) => setNbTitle(e.target.value)} placeholder="Title *" className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input required value={nbAuthor} onChange={(e) => setNbAuthor(e.target.value)} placeholder="Author *" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <select value={nbDeptId} onChange={(e) => setNbDeptId(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-[#D7CFC0]">
                {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.short_name}</option>)}
              </select>
              <select value={nbSem} onChange={(e) => setNbSem(Number(e.target.value))} className="px-3 py-2 rounded-xl border border-[#D7CFC0]">
                {[1,2,3,4,5,6,7,8].map((s) => <option key={s} value={s}>Semester {s}</option>)}
              </select>
              <input required value={nbSubject} onChange={(e) => setNbSubject(e.target.value)} placeholder="Subject *" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input required value={nbShelf} onChange={(e) => setNbShelf(e.target.value)} placeholder="Shelf No (e.g. CSE-D1) *" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input type="number" min={1} max={50} value={nbCopies} onChange={(e) => setNbCopies(Number(e.target.value))} placeholder="Copies" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={nbIsbn} onChange={(e) => setNbIsbn(e.target.value)} placeholder="ISBN (optional)" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={nbPub} onChange={(e) => setNbPub(e.target.value)} placeholder="Publisher (optional)" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={nbEd} onChange={(e) => setNbEd(e.target.value)} placeholder="Edition (optional)" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input type="number" value={nbYear} onChange={(e) => setNbYear(e.target.value)} placeholder="Year (optional)" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <textarea required rows={2} value={nbDesc} onChange={(e) => setNbDesc(e.target.value)} placeholder="Short description *" className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#D7CFC0]" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddBook(false)} className="px-4 py-2 rounded-xl border border-[#D7CFC0] text-sm">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">Create Book</button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT / VERIFY BOOK MODAL */}
      {editingBook && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveBookEdit} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl my-8">
            <h3 className="font-editorial text-xl font-bold">Verify / Edit Bibliographic Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <input required value={editingBook.title} onChange={(e) => setEditingBook({ ...editingBook, title: e.target.value })} placeholder="Title" className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input required value={editingBook.author} onChange={(e) => setEditingBook({ ...editingBook, author: e.target.value })} placeholder="Author" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input required value={editingBook.shelf_number} onChange={(e) => setEditingBook({ ...editingBook, shelf_number: e.target.value })} placeholder="Shelf" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={editingBook.isbn || ''} onChange={(e) => setEditingBook({ ...editingBook, isbn: e.target.value })} placeholder="Verified ISBN" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={editingBook.publisher || ''} onChange={(e) => setEditingBook({ ...editingBook, publisher: e.target.value })} placeholder="Publisher" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={editingBook.edition || ''} onChange={(e) => setEditingBook({ ...editingBook, edition: e.target.value })} placeholder="Edition" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input type="number" value={editingBook.publication_year || ''} onChange={(e) => setEditingBook({ ...editingBook, publication_year: e.target.value ? Number(e.target.value) : null })} placeholder="Publication Year" className="px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <input value={editingBook.cover_image_url || ''} onChange={(e) => setEditingBook({ ...editingBook, cover_image_url: e.target.value })} placeholder="Verified Cover Image URL" className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#D7CFC0]" />
              <label className="sm:col-span-2 flex items-center gap-2 text-xs font-semibold text-[#064E3B]">
                <input type="checkbox" checked={editingBook.metadata_verified} onChange={(e) => setEditingBook({ ...editingBook, metadata_verified: e.target.checked })} className="accent-[#064E3B]" />
                Mark bibliographic metadata as librarian-verified
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingBook(null)} className="px-4 py-2 rounded-xl border border-[#D7CFC0] text-sm">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">Save Metadata</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
