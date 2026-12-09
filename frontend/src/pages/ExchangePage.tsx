import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  BookHeart,
  CheckCircle2,
  Gift,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Department, Donation, ExchangeRequest } from '../types';

export const ExchangePage: React.FC = () => {
  const { user, refreshNotifications } = useAuth();
  const [tab, setTab] = useState<'browse' | 'donate' | 'my'>('browse');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [myDonations, setMyDonations] = useState<Donation[]>([]);
  const [myExchanges, setMyExchanges] = useState<ExchangeRequest[]>([]);
  const [deptFilter, setDeptFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Donation Form
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [departmentId, setDepartmentId] = useState<number>(1);
  const [subject, setSubject] = useState('');
  const [edition, setEdition] = useState('');
  const [condition, setCondition] = useState('Good');
  const [photoUrl, setPhotoUrl] = useState('');
  const [donorName, setDonorName] = useState('');
  const [donorEmail, setDonorEmail] = useState('');
  const [donorMobile, setDonorMobile] = useState('');
  const [uploading, setUploading] = useState(false);

  // Exchange modal state
  const [exchangeTarget, setExchangeTarget] = useState<Donation | null>(null);
  const [offeredTitle, setOfferedTitle] = useState('');
  const [offeredAuthor, setOfferedAuthor] = useState('');
  const [offeredEdition, setOfferedEdition] = useState('');
  const [offeredCondition, setOfferedCondition] = useState('Good');
  const [exchangeMsg, setExchangeMsg] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [depts, dons] = await Promise.all([
        apiFetch<Department[]>('/api/departments'),
        apiFetch<Donation[]>(`/api/donations${deptFilter ? `?department_id=${deptFilter}` : ''}`),
      ]);
      setDepartments(depts);
      if (depts.length > 0 && !departmentId) setDepartmentId(depts[0].id);
      setDonations(dons.filter((d) => d.status === 'approved' && d.is_available_for_exchange));

      if (user?.role === 'student') {
        const [md, mex] = await Promise.all([
          apiFetch<Donation[]>('/api/donations/my'),
          apiFetch<ExchangeRequest[]>('/api/exchanges/my'),
        ]);
        setMyDonations(md);
        setMyExchanges(mex);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [deptFilter, user]);

  useEffect(() => {
    if (user) {
      setDonorName(user.full_name);
      setDonorEmail(user.email);
      if (user.student_profile) {
        setDonorMobile(user.student_profile.mobile_number);
        setDepartmentId(user.student_profile.department_id);
      }
    }
  }, [user]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ url: string }>('/api/uploads/image', { method: 'POST', body: fd });
      setPhotoUrl(res.url);
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleDonateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await apiFetch('/api/donations', {
        method: 'POST',
        body: JSON.stringify({
          donor_name: donorName,
          donor_email: donorEmail,
          donor_mobile: donorMobile,
          title,
          author,
          department_id: departmentId,
          subject,
          edition: edition || null,
          condition,
          photo_url: photoUrl || null,
          is_available_for_exchange: true,
        }),
      });
      setMsg({
        type: 'ok',
        text: 'Donation submitted! A librarian will verify the book before it is listed in the Book Exchange or active inventory.',
      });
      setTitle('');
      setAuthor('');
      setSubject('');
      setEdition('');
      setPhotoUrl('');
      await loadAll();
      refreshNotifications();
      if (user?.role === 'student') setTab('my');
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    }
  };

  const handleExchangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exchangeTarget) return;
    setMsg(null);
    try {
      await apiFetch('/api/exchanges', {
        method: 'POST',
        body: JSON.stringify({
          target_donation_id: exchangeTarget.id,
          offered_book_title: offeredTitle,
          offered_book_author: offeredAuthor,
          offered_book_edition: offeredEdition || null,
          offered_book_condition: offeredCondition,
          message: exchangeMsg || null,
        }),
      });
      setMsg({ type: 'ok', text: `Exchange request sent for '${exchangeTarget.title}'!` });
      setExchangeTarget(null);
      setOfferedTitle('');
      setOfferedAuthor('');
      setOfferedEdition('');
      setExchangeMsg('');
      await loadAll();
      refreshNotifications();
      setTab('my');
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="bg-[#064E3B] text-white rounded-2xl p-7 shadow-lg border border-[#C89B3C]/30 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C89B3C]/20 border border-[#C89B3C]/40 text-[#F6EBD0] text-xs font-semibold">
            <BookHeart className="w-3.5 h-3.5" /> Peer Textbook Donation &amp; Exchange
          </span>
          <h1 className="mt-2.5 font-editorial text-2xl sm:text-3xl font-bold text-[#FAF7F2]">
            BookBridge Exchange &amp; Donations
          </h1>
          <p className="mt-1 text-sm text-[#CBE7DC] max-w-2xl">
            Donate semester textbooks you no longer need or offer one in exchange for verified peer donations. Every donation is verified by a librarian before listing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setTab('browse')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
              tab === 'browse' ? 'bg-[#C89B3C] text-[#11221B]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Browse Verified ({donations.length})
          </button>
          <button
            onClick={() => setTab('donate')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
              tab === 'donate' ? 'bg-[#C89B3C] text-[#11221B]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Donate a Book
          </button>
          {user?.role === 'student' && (
            <button
              onClick={() => setTab('my')}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                tab === 'my' ? 'bg-[#C89B3C] text-[#11221B]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              My Donations &amp; Exchanges
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div
          className={`mb-5 p-4 rounded-xl border text-sm ${
            msg.type === 'ok'
              ? 'bg-[#ECFDF5] border-[#065F46]/30 text-[#064E3B]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {msg.text}
        </div>
      )}

      {tab === 'browse' && (
        <div>
          <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-[#D7CFC0] bg-white text-sm"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.short_name}
                </option>
              ))}
            </select>
            <button
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#064E3B]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh List
            </button>
          </div>

          {loading ? (
            <div className="h-48 bg-white rounded-2xl border border-[#E7E0D3] animate-pulse" />
          ) : donations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E7E0D3] p-12 text-center">
              <Gift className="w-10 h-10 mx-auto text-[#C89B3C] mb-2" />
              <p className="font-editorial text-lg font-semibold">No verified donated books available right now</p>
              <p className="text-xs text-[#52665E] mt-1">Be the first to donate a textbook for your juniors!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {donations.map((d) => (
                <div
                  key={d.id}
                  className="bg-white rounded-2xl border border-[#E7E0D3] p-5 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    {d.photo_url && (
                      <img
                        src={d.photo_url}
                        alt={d.title}
                        className="w-full h-36 object-cover rounded-xl mb-3 border border-[#E7E0D3]"
                      />
                    )}
                    <div className="flex items-center justify-between text-xs font-semibold text-[#065F46]">
                      <span>{d.department_code} • {d.subject}</span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#064E3B]">
                        <ShieldCheck className="w-3 h-3" /> Verified
                      </span>
                    </div>
                    <h3 className="mt-2 font-editorial text-lg font-bold text-[#11221B]">{d.title}</h3>
                    <p className="text-xs text-[#52665E]">by {d.author}</p>
                    <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#3E524A]">
                      {d.edition && (
                        <span className="px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E7E0D3]">
                          Edition: {d.edition}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-[#FAF7F2] border border-[#E7E0D3]">
                        Condition: {d.condition}
                      </span>
                    </div>
                    <p className="mt-3 text-xs text-[#52665E]">Donated by {d.donor_name}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#F0EAE0]">
                    {user?.role === 'student' ? (
                      <button
                        onClick={() => setExchangeTarget(d)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-[#065F46] text-white text-xs font-semibold transition-colors"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" /> Request Book Exchange
                      </button>
                    ) : (
                      <Link
                        to="/auth"
                        className="block w-full text-center py-2.5 rounded-xl bg-[#FAF7F2] border border-[#D7CFC0] text-xs font-semibold text-[#11221B]"
                      >
                        Sign in as Student to Exchange
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'donate' && (
        <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-[#E7E0D3] p-6 sm:p-8 shadow-sm">
          {!user ? (
            <div className="text-center py-8">
              <p className="text-sm text-[#52665E]">Please sign in to submit a textbook donation.</p>
              <Link to="/auth" className="mt-3 inline-block px-5 py-2.5 rounded-xl bg-[#064E3B] text-white text-sm font-semibold">
                Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleDonateSubmit} className="space-y-4">
              <div>
                <h2 className="font-editorial text-xl font-bold text-[#11221B]">Donate an Engineering Textbook</h2>
                <p className="text-xs text-[#52665E] mt-0.5">
                  Unverified donations are never added directly to active library inventory until inspected by a librarian.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Book Title *</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Computer Organization and Architecture"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Author *</label>
                  <input
                    required
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="e.g. William Stallings"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Department *</label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.short_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Subject *</label>
                  <input
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Computer Organization"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Edition</label>
                  <input
                    value={edition}
                    onChange={(e) => setEdition(e.target.value)}
                    placeholder="e.g. 10th Edition"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Book Condition *</label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  >
                    <option value="New">New</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Book Photograph</label>
                  <label className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-[#065F46] bg-[#ECFDF5]/60 text-xs font-semibold text-[#064E3B] cursor-pointer hover:bg-[#ECFDF5]">
                    <ImagePlus className="w-4 h-4" />
                    {uploading ? 'Uploading...' : photoUrl ? 'Photo Uploaded ✓' : 'Upload Photo'}
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Donor Name *</label>
                  <input
                    required
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#52665E] mb-1">Donor Mobile *</label>
                  <input
                    required
                    value={donorMobile}
                    onChange={(e) => setDonorMobile(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#064E3B] hover:bg-[#065F46] text-white font-semibold transition-colors"
              >
                Submit Donation for Verification
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'my' && user?.role === 'student' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
            <h2 className="font-editorial text-lg font-bold mb-4">My Submitted Donations</h2>
            {myDonations.length === 0 ? (
              <p className="text-xs text-[#52665E]">You have not submitted any donations yet.</p>
            ) : (
              <div className="space-y-3">
                {myDonations.map((d) => (
                  <div key={d.id} className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#11221B]">
                      <span>{d.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#D7CFC0] uppercase">
                        {d.status}
                      </span>
                    </div>
                    <p className="text-[#52665E] mt-1">{d.author} • {d.department_code}</p>
                    {d.review_notes && <p className="mt-1 text-[#065F46]">Note: {d.review_notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm">
            <h2 className="font-editorial text-lg font-bold mb-4">My Exchange Requests</h2>
            {myExchanges.length === 0 ? (
              <p className="text-xs text-[#52665E]">No exchange requests submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {myExchanges.map((ex) => (
                  <div key={ex.id} className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#E7E0D3] text-xs">
                    <div className="flex items-center justify-between font-semibold text-[#11221B]">
                      <span>Want: {ex.target_donation?.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#D7CFC0] uppercase">
                        {ex.status}
                      </span>
                    </div>
                    <p className="text-[#52665E] mt-1">
                      Offered: {ex.offered_book_title} by {ex.offered_book_author} ({ex.offered_book_condition})
                    </p>
                    {ex.review_notes && <p className="mt-1 text-[#065F46]">Review: {ex.review_notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Exchange Modal */}
      {exchangeTarget && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E7E0D3] shadow-2xl">
            <h3 className="font-editorial text-xl font-bold text-[#11221B]">
              Request Exchange for "{exchangeTarget.title}"
            </h3>
            <p className="text-xs text-[#52665E] mt-1">
              Specify the textbook you are offering in exchange.
            </p>
            <form onSubmit={handleExchangeSubmit} className="mt-4 space-y-3">
              <input
                required
                value={offeredTitle}
                onChange={(e) => setOfferedTitle(e.target.value)}
                placeholder="Offered Book Title *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
              />
              <input
                required
                value={offeredAuthor}
                onChange={(e) => setOfferedAuthor(e.target.value)}
                placeholder="Offered Book Author *"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={offeredEdition}
                  onChange={(e) => setOfferedEdition(e.target.value)}
                  placeholder="Edition (optional)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                />
                <select
                  value={offeredCondition}
                  onChange={(e) => setOfferedCondition(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
                >
                  <option value="New">New</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={exchangeMsg}
                onChange={(e) => setExchangeMsg(e.target.value)}
                placeholder="Message to donor / librarian..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExchangeTarget(null)}
                  className="px-4 py-2 rounded-xl border border-[#D7CFC0] text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#064E3B] text-white text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" /> Submit Exchange
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
