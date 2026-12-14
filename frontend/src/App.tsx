import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { AdminPortalPage } from './pages/AdminPortalPage';
import { AuthPage } from './pages/AuthPage';
import { BookDetailPage } from './pages/BookDetailPage';
import { CataloguePage } from './pages/CataloguePage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { ExchangePage } from './pages/ExchangePage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { StudentProfilePage } from './pages/StudentProfilePage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#11221B]">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<CataloguePage />} />
              <Route path="/departments" element={<DepartmentsPage />} />
              <Route path="/books/:id" element={<BookDetailPage />} />
              <Route path="/exchange" element={<ExchangePage />} />
              <Route path="/dashboard" element={<StudentDashboardPage />} />
              <Route path="/profile" element={<StudentProfilePage />} />
              <Route path="/admin" element={<AdminPortalPage />} />
              <Route path="/auth" element={<AuthPage />} />
            </Routes>
          </main>
          <footer className="bg-[#043927] text-[#CBE7DC] border-t border-[#C89B3C]/25 py-6 px-4 text-xs">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <img src="/logo.jpg" alt="BOOKBRIDGE" className="w-5 h-5 rounded object-cover border border-[#C89B3C]/40" />
                <span>
                  <span className="font-editorial font-bold text-[#FAF7F2]">BOOKBRIDGE</span> — One Library. Every Branch. Unlimited Knowledge.
                </span>
              </div>
              <div className="text-[#9EC4B6]">
                14-Day Standard Loan • ₹10/Day Late Return Fine • Verified Book Exchange
              </div>
            </div>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
