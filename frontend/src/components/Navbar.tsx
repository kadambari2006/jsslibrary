import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bell,
  Compass,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NotificationDrawer } from './NotificationDrawer';

export const Navbar: React.FC = () => {
  const { user, unreadCount, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user?.role === 'librarian' || user?.role === 'admin';

  const navItems = [
    { to: '/', label: 'Catalogue', icon: Compass },
    { to: '/departments', label: 'Departments', icon: Library },
    { to: '/exchange', label: 'Book Exchange', icon: ArrowLeftRight },
    ...(user?.role === 'student'
      ? [{ to: '/dashboard', label: 'Student Dashboard', icon: LayoutDashboard }]
      : []),
    ...(isStaff
      ? [{ to: '/admin', label: 'Librarian Portal', icon: ShieldCheck }]
      : []),
  ];

  const handleLogout = () => {
    logout();
    navigate('/');
    setMobileOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#064E3B] text-white border-b border-[#C89B3C]/25 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden bg-[#043927] border border-[#C89B3C]/50 flex items-center justify-center shadow-inner group-hover:border-[#C89B3C] transition-colors">
              <img src="/logo.jpg" alt="BOOKBRIDGE" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-editorial text-lg sm:text-xl font-bold tracking-wide text-[#FAF7F2]">
                  BOOKBRIDGE
                </span>
                <span className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-[#C89B3C]/20 text-[#F6EBD0] border border-[#C89B3C]/35">
                  Demo Ready
                </span>
              </div>
              <p className="hidden md:block text-[11px] text-[#B9DDD0] tracking-tight">
                One Library. Every Branch. Unlimited Knowledge.
              </p>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                    active
                      ? 'bg-[#065F46] text-[#F6EBD0] border border-[#C89B3C]/35 shadow-sm'
                      : 'text-[#D6EFE5] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <button
                  onClick={() => setNotifOpen(true)}
                  className="relative p-2 rounded-lg bg-[#043927] hover:bg-[#065F46] border border-white/10 transition-colors"
                  aria-label="Open notifications"
                >
                  <Bell className="w-4 h-4 text-[#F6EBD0]" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C89B3C] text-[#11221B] font-tabular text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <Link
                  to={user.role === 'student' ? '/profile' : '/admin'}
                  className="hidden sm:flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-lg bg-[#043927] hover:bg-[#065F46] border border-white/10 transition-colors"
                >
                  <UserCircle className="w-4 h-4 text-[#C89B3C]" />
                  <div className="text-left leading-tight">
                    <div className="text-xs font-semibold text-white max-w-[130px] truncate">
                      {user.full_name}
                    </div>
                    <div className="text-[10px] text-[#B9DDD0] uppercase tracking-wider">
                      {user.role === 'student' && user.student_profile
                        ? `${user.student_profile.department_code} • Sem ${user.student_profile.semester}`
                        : user.role}
                    </div>
                  </div>
                </Link>

                <button
                  onClick={handleLogout}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 text-white transition-colors"
                  title="Sign out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/auth"
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#C89B3C] hover:bg-[#B88B2E] text-[#11221B] transition-colors shadow-sm"
                >
                  Sign In / Register
                </Link>
              </div>
            )}

            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg hover:bg-white/10"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#043927] px-4 py-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    active ? 'bg-[#065F46] text-[#F6EBD0]' : 'text-[#D6EFE5] hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
            {user && (
              <>
                {user.role === 'student' && (
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-[#D6EFE5] hover:bg-white/10"
                  >
                    <UserCircle className="w-4 h-4" /> My Profile &amp; Fines
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-red-200 hover:bg-white/10"
                >
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </>
            )}
          </div>
        )}
      </header>

      <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </>
  );
};
