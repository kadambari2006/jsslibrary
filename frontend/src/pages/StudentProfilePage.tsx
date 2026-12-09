import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Bookmark, IndianRupee, Receipt, UserCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Book, BorrowTransaction, Donation, ExchangeRequest, FineRecord } from '../types';

export const StudentProfilePage: React.FC = () => {
  const { user } = useAuth();
  const [fines, setFines] = useState<FineRecord[]>([]);
  const [txs, setTxs] = useState<BorrowTransaction[]>([]);
  const [saved, setSaved] = useState<Book[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [exchanges, setExchanges] = useState<ExchangeRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<FineRecord[]>('/api/fines/my'),
      apiFetch<BorrowTransaction[]>('/api/borrow/my-transactions'),
      apiFetch<Book[]>('/api/saved-books'),
      apiFetch<Donation[]>('/api/donations/my'),
      apiFetch<ExchangeRequest[]>('/api/exchanges/my'),
    ])
      .then(([f, t, s, d, ex]) => {
        setFines(f);
        setTxs(t);
        setSaved(s);
        setDonations(d);
        setExchanges(ex);
      })
      .finally(() => setLoading(false));
  }, []);

  if (!user || !user.student_profile) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-sm text-[#52665E]">Sign in as a student to view your profile.</p>
      </div>
    );
  }

  const sp = user.student_profile;
  const totalUnpaid = fines.reduce((acc, f) => acc + f.remaining_amount, 0);
  const pendingReturns = txs.filter((t) => t.status === 'issued');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#064E3B] text-[#F6EBD0] flex items-center justify-center">
            <UserCircle className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-editorial text-2xl font-bold text-[#11221B]">{user.full_name}</h1>
            <p className="text-sm text-[#52665E]">
              <span className="font-tabular font-semibold text-[#11221B]">{sp.usn}</span> • {sp.department_name} (Sem {sp.semester})
            </p>
            <p className="text-xs text-[#52665E] mt-0.5">
              {user.email} • {sp.mobile_number}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-right">
            <div className="text-[11px] uppercase tracking-wider text-[#52665E]">Outstanding Fine</div>
            <div className={`font-tabular text-xl font-bold ${totalUnpaid > 0 ? 'text-red-700' : 'text-[#065F46]'}`}>
              ₹{totalUnpaid}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-60 rounded-2xl bg-white border border-[#E7E0D3] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Fine Ledger */}
          <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
            <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2 mb-4">
              <IndianRupee className="w-4 h-4 text-[#C89B3C]" /> Fine History &amp; Payments
            </h2>
            {fines.length === 0 ? (
              <p className="text-xs text-[#52665E]">Clean record — no overdue fines recorded.</p>
            ) : (
              <div className="space-y-3">
                {fines.map((f) => (
                  <div key={f.id} className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-semibold text-[#11221B]">
                      <span>{f.book_title}</span>
                      <span className="uppercase px-2 py-0.5 rounded bg-white border border-[#D7CFC0]">{f.status}</span>
                    </div>
                    <div className="text-[#52665E] flex flex-wrap gap-x-4 gap-y-1 font-tabular">
                      <span>Overdue: {f.overdue_days}d × ₹{f.daily_rate}</span>
                      <span>Total: ₹{f.amount}</span>
                      <span>Paid: ₹{f.paid_amount}</span>
                      <span>Waived: ₹{f.waived_amount}</span>
                      <span className="font-bold text-[#11221B]">Due: ₹{f.remaining_amount}</span>
                    </div>
                    {f.waive_reason && (
                      <p className="text-[11px] text-[#065F46]">Adjustment Note: {f.waive_reason}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending Returns */}
          <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
            <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2 mb-4">
              <Receipt className="w-4 h-4 text-[#065F46]" /> Pending Returns ({pendingReturns.length})
            </h2>
            {pendingReturns.length === 0 ? (
              <p className="text-xs text-[#52665E]">No books currently checked out.</p>
            ) : (
              <div className="space-y-2.5">
                {pendingReturns.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-xs">
                    <div className="font-semibold text-[#11221B]">{t.book.title}</div>
                    <div className="mt-1 text-[#52665E]">{t.countdown_message}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Exchange & Donation History */}
          <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
            <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2 mb-4">
              <ArrowLeftRight className="w-4 h-4 text-[#C89B3C]" /> Donations &amp; Exchange History
            </h2>
            <div className="space-y-3 text-xs">
              <div>
                <div className="font-semibold uppercase tracking-wider text-[#52665E] mb-2">
                  My Donations ({donations.length})
                </div>
                {donations.length === 0 ? (
                  <p className="text-[#52665E]">No donations submitted yet.</p>
                ) : (
                  donations.map((d) => (
                    <div key={d.id} className="p-2.5 rounded-lg bg-[#FAF7F2] border border-[#E7E0D3] mb-2 flex justify-between">
                      <span className="font-medium">{d.title}</span>
                      <span className="uppercase font-semibold text-[#064E3B]">{d.status}</span>
                    </div>
                  ))
                )}
              </div>
              <div className="pt-2 border-t border-[#E7E0D3]">
                <div className="font-semibold uppercase tracking-wider text-[#52665E] mb-2">
                  My Exchange Requests ({exchanges.length})
                </div>
                {exchanges.length === 0 ? (
                  <p className="text-[#52665E]">No exchange requests yet.</p>
                ) : (
                  exchanges.map((ex) => (
                    <div key={ex.id} className="p-2.5 rounded-lg bg-[#FAF7F2] border border-[#E7E0D3] mb-2 flex justify-between">
                      <span className="font-medium">
                        Offered "{ex.offered_book_title}" for "{ex.target_donation?.title}"
                      </span>
                      <span className="uppercase font-semibold text-[#064E3B]">{ex.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Saved Books */}
          <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
            <h2 className="font-editorial text-lg font-bold text-[#11221B] flex items-center gap-2 mb-4">
              <Bookmark className="w-4 h-4 text-[#065F46]" /> Saved Books ({saved.length})
            </h2>
            {saved.length === 0 ? (
              <p className="text-xs text-[#52665E]">No saved books.</p>
            ) : (
              <div className="space-y-2">
                {saved.map((b) => (
                  <Link
                    key={b.id}
                    to={`/books/${b.id}`}
                    className="block p-3 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] hover:border-[#064E3B] text-xs"
                  >
                    <div className="font-semibold text-[#11221B]">{b.title}</div>
                    <div className="text-[#52665E]">{b.author} • {b.available_copies} available</div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
