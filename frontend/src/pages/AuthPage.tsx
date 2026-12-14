import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { KeyRound, ShieldCheck, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AuthUser, Department } from '../types';

export const AuthPage: React.FC = () => {
  const { login, setSessionUser } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register
  const [fullName, setFullName] = useState('');
  const [usn, setUsn] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [deptId, setDeptId] = useState<number>(1);
  const [semester, setSemester] = useState<number>(3);
  const [regPassword, setRegPassword] = useState('');

  // Forgot / Reset
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [simCode, setSimCode] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Department[]>('/api/departments')
      .then((list) => {
        setDepartments(list);
        if (list.length > 0) setDeptId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const routeAfterAuth = (u: AuthUser) => {
    if (u.role === 'librarian' || u.role === 'admin') {
      navigate('/admin');
    } else {
      navigate('/dashboard');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = await login(email, password);
      routeAfterAuth(u);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const quickDemoLogin = async (demoEmail: string, demoPass: string) => {
    setError(null);
    setBusy(true);
    try {
      const u = await login(demoEmail, demoPass);
      routeAfterAuth(u);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ access_token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          usn,
          email: regEmail,
          mobile_number: mobile,
          department_id: deptId,
          semester,
          password: regPassword,
        }),
      });
      setSessionUser(res.access_token, res.user);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string; simulator_reset_token: string | null }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setInfo(res.message);
      setSimCode(res.simulator_reset_token);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: forgotEmail,
          reset_token: resetToken,
          new_password: newPassword,
        }),
      });
      setInfo(res.message);
      setMode('login');
      setEmail(forgotEmail);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left brand & Demo accounts panel */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-5 bg-[#064E3B] text-white rounded-2xl p-7 shadow-xl border border-[#C89B3C]/30"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#C89B3C]/50 shadow-sm shrink-0">
              <img src="/logo.jpg" alt="BOOKBRIDGE" className="w-full h-full object-cover" />
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C89B3C]/20 border border-[#C89B3C]/40 text-[#F6EBD0] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Interactive Demo Accounts
            </div>
          </div>
          <h1 className="font-editorial text-2xl font-bold text-[#FAF7F2]">
            Welcome to BOOKBRIDGE
          </h1>
          <p className="mt-2 text-sm text-[#CBE7DC] leading-relaxed">
            Sign in with your college credentials, register as a new engineering student, or test every workflow instantly using our seeded Demo Accounts.
          </p>

          <div className="mt-6 space-y-3">
            <div className="p-3.5 rounded-xl bg-[#043927] border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C89B3C]">
                    DEMO • Student
                  </span>
                  <p className="text-sm font-semibold">Aarav Sharma (1JS23CS001)</p>
                  <p className="text-xs text-[#B9DDD0] font-tabular">aarav.sharma@bookbridge.edu</p>
                </div>
                <button
                  disabled={busy}
                  onClick={() => quickDemoLogin('aarav.sharma@bookbridge.edu', 'student123')}
                  className="px-3 py-1.5 rounded-lg bg-[#C89B3C] hover:bg-[#B88B2E] text-[#11221B] text-xs font-bold shrink-0"
                >
                  Login
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#043927] border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C89B3C]">
                    DEMO • Librarian
                  </span>
                  <p className="text-sm font-semibold">Meenakshi Sundaram</p>
                  <p className="text-xs text-[#B9DDD0] font-tabular">librarian@bookbridge.edu</p>
                </div>
                <button
                  disabled={busy}
                  onClick={() => quickDemoLogin('librarian@bookbridge.edu', 'librarian123')}
                  className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] hover:bg-white text-[#064E3B] text-xs font-bold shrink-0"
                >
                  Login
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#043927] border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-semibold text-[#C89B3C]">
                    DEMO • Administrator
                  </span>
                  <p className="text-sm font-semibold">Dr. Ramesh Chandra</p>
                  <p className="text-xs text-[#B9DDD0] font-tabular">admin@bookbridge.edu</p>
                </div>
                <button
                  disabled={busy}
                  onClick={() => quickDemoLogin('admin@bookbridge.edu', 'admin123')}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold shrink-0"
                >
                  Login
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-white/15 text-xs text-[#B9DDD0] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#C89B3C] shrink-0" />
            <span>Role-based access control enforces strict separation between Student, Librarian, and Admin portals.</span>
          </div>
        </motion.div>

        {/* Right Form Panel */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-7 bg-white rounded-2xl p-7 shadow-sm border border-[#E7E0D3]"
        >
          <div className="flex items-center gap-2 border-b border-[#E7E0D3] pb-4 mb-6">
            <button
              onClick={() => { setMode('login'); setError(null); }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'login' ? 'bg-[#064E3B] text-white' : 'text-[#52665E] hover:bg-[#FAF7F2]'
              }`}
            >
              <UserCheck className="w-4 h-4" /> Sign In
            </button>
            <button
              onClick={() => { setMode('register'); setError(null); }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'register' ? 'bg-[#064E3B] text-white' : 'text-[#52665E] hover:bg-[#FAF7F2]'
              }`}
            >
              <UserPlus className="w-4 h-4" /> Student Registration
            </button>
            <button
              onClick={() => { setMode('forgot'); setError(null); }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'forgot' ? 'bg-[#064E3B] text-white' : 'text-[#52665E] hover:bg-[#FAF7F2]'
              }`}
            >
              <KeyRound className="w-4 h-4" /> Forgot Password
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 p-3 rounded-xl bg-[#ECFDF5] border border-[#065F46]/30 text-[#064E3B] text-sm">
              {info}
              {simCode && (
                <div className="mt-1 font-tabular font-bold">
                  Simulator Reset Code: {simCode}
                </div>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1.5">
                  College Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@bookbridge.edu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-[#064E3B] hover:bg-[#065F46] text-white font-semibold transition-colors disabled:opacity-60"
              >
                {busy ? 'Signing in...' : 'Sign In to BookBridge'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  Student Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Ananya Rao"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  USN / Registration No.
                </label>
                <input
                  required
                  value={usn}
                  onChange={(e) => setUsn(e.target.value)}
                  placeholder="1JS24CS042"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B] font-tabular uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  Mobile Number
                </label>
                <input
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  College Email
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="ananya.rao@college.edu"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  Department
                </label>
                <select
                  value={deptId}
                  onChange={(e) => setDeptId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.short_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E] mb-1">
                  Password (min 6 characters)
                </label>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-xl bg-[#064E3B] hover:bg-[#065F46] text-white font-semibold transition-colors disabled:opacity-60"
                >
                  {busy ? 'Creating Account...' : 'Create Student Account'}
                </button>
              </div>
            </form>
          )}

          {mode === 'forgot' && (
            <div className="space-y-6">
              <form onSubmit={handleRequestReset} className="space-y-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E]">
                  Step 1: Enter your registered college email
                </label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="student@bookbridge.edu"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] focus:bg-white focus:outline-none focus:border-[#064E3B]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2.5 rounded-xl bg-[#064E3B] text-white text-sm font-semibold"
                  >
                    Generate Code
                  </button>
                </div>
              </form>

              <form onSubmit={handleResetPassword} className="space-y-3 pt-4 border-t border-[#E7E0D3]">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#52665E]">
                  Step 2: Enter Verification Code &amp; New Password
                </label>
                <input
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="8-character reset code"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2] font-tabular uppercase"
                />
                <input
                  type="password"
                  minLength={6}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 characters)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D7CFC0] bg-[#FAF7F2]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 rounded-xl bg-[#C89B3C] hover:bg-[#B88B2E] text-[#11221B] font-semibold"
                >
                  Reset Password
                </button>
              </form>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};
