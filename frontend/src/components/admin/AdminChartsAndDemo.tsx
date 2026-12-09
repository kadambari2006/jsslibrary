import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BookCheck,
  BookOpen,
  Clock,
  Download,
  Gift,
  IndianRupee,
  Play,
  RotateCcw,
  Send,
  Users,
} from 'lucide-react';
import { downloadCsvReport } from '../../api/client';

export interface AdminDashboardPayload {
  stats: {
    total_books: number;
    total_physical_copies: number;
    available_copies: number;
    currently_borrowed_books: number;
    overdue_books: number;
    registered_students: number;
    pending_borrow_requests: number;
    pending_book_donations: number;
    outstanding_fines: number;
    total_donations: number;
    collected_fines: number;
  };
  charts: {
    department_wise_borrowing: { department: string; name: string; borrowed: number; books: number }[];
    most_borrowed_books: { title: string; full_title: string; count: number }[];
    monthly_borrowing_trends: { month: string; borrowed: number; returned: number }[];
    overdue_returns: { category: string; count: number }[];
    fine_collection: { name: string; amount: number }[];
    book_inventory_status: { status: string; count: number }[];
  };
}

const PIE_COLORS = ['#064E3B', '#C89B3C', '#0D9488', '#DC2626'];

interface Props {
  dashboard: AdminDashboardPayload;
  simBusy: string | null;
  onSimulate: (action: string) => void;
}

export const AdminChartsAndDemo: React.FC<Props> = ({ dashboard, simBusy, onSimulate }) => {
  const { stats, charts } = dashboard;

  const kpis = [
    { label: 'Total Books', val: stats.total_books, icon: BookOpen, tone: 'text-[#064E3B]' },
    { label: 'Physical Copies', val: stats.total_physical_copies, icon: BookOpen, tone: 'text-[#065F46]' },
    { label: 'Available Copies', val: stats.available_copies, icon: BookCheck, tone: 'text-[#047857]' },
    { label: 'Currently Borrowed', val: stats.currently_borrowed_books, icon: Clock, tone: 'text-[#064E3B]' },
    { label: 'Overdue Books', val: stats.overdue_books, icon: AlertTriangle, tone: 'text-red-700' },
    { label: 'Registered Students', val: stats.registered_students, icon: Users, tone: 'text-[#064E3B]' },
    { label: 'Pending Requests', val: stats.pending_borrow_requests, icon: Clock, tone: 'text-[#C89B3C]' },
    { label: 'Pending Donations', val: stats.pending_book_donations, icon: Gift, tone: 'text-[#C89B3C]' },
    { label: 'Outstanding Fines', val: `₹${stats.outstanding_fines}`, icon: IndianRupee, tone: 'text-red-700' },
    { label: 'Total Donations', val: stats.total_donations, icon: Gift, tone: 'text-[#065F46]' },
  ];

  const demoActions = [
    { id: 'issue_book', label: 'Issue a Book', icon: BookCheck },
    { id: 'send_reminder', label: 'Send Return Reminder', icon: Send },
    { id: 'advance_overdue', label: 'Advance Into Overdue', icon: AlertTriangle },
    { id: 'calculate_fines', label: 'Calculate Fines (₹10/d)', icon: IndianRupee },
    { id: 'return_book', label: 'Return a Book', icon: RotateCcw },
    { id: 'process_donation', label: 'Process Donation', icon: Gift },
  ];

  return (
    <div className="space-y-6">
      {/* Demo Mode Simulator Controls */}
      <div className="bg-[#064E3B] text-white rounded-2xl p-5 border border-[#C89B3C]/40 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F6EBD0]">
              <Play className="w-3.5 h-3.5 text-[#C89B3C]" /> Demo Mode Interactive Simulator (Live SQLite Updates)
            </div>
            <p className="text-xs text-[#CBE7DC] mt-0.5">
              Trigger real database-backed workflows for issuing, reminders, overdue advancement, ₹10/day fines, returns, and donations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {demoActions.map((a) => {
              const Icon = a.icon;
              const running = simBusy === a.id;
              return (
                <button
                  key={a.id}
                  disabled={!!simBusy}
                  onClick={() => onSimulate(a.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#043927] hover:bg-[#065F46] border border-[#C89B3C]/40 text-xs font-semibold text-[#FAF7F2] transition-colors disabled:opacity-60"
                >
                  <Icon className="w-3.5 h-3.5 text-[#C89B3C]" />
                  {running ? 'Running...' : a.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 10 KPI Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white rounded-2xl p-4 border border-[#E7E0D3] shadow-sm">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#52665E]">
                <span className="truncate">{k.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${k.tone}`} />
              </div>
              <div className={`mt-2 font-tabular text-2xl font-bold ${k.tone}`}>{k.val}</div>
            </div>
          );
        })}
      </div>

      {/* CSV Report Export Bar */}
      <div className="bg-white rounded-2xl p-4 border border-[#E7E0D3] flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#52665E]">
          Export Library Reports (CSV)
        </span>
        <div className="flex flex-wrap gap-2">
          {(['books', 'transactions', 'overdue', 'fines', 'donations'] as const).map((rep) => (
            <button
              key={rep}
              onClick={() => downloadCsvReport(rep)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#ECFDF5] border border-[#D7CFC0] text-xs font-semibold text-[#064E3B]"
            >
              <Download className="w-3.5 h-3.5" /> {rep.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* 6 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Department-wise Borrowing */}
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <h3 className="font-editorial text-base font-bold text-[#11221B] mb-3">
            Department-wise Borrowing &amp; Titles
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.department_wise_borrowing}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE7DA" />
                <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="borrowed" name="Transactions" fill="#064E3B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="books" name="Catalogue Titles" fill="#C89B3C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Most Borrowed Books */}
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <h3 className="font-editorial text-base font-bold text-[#11221B] mb-3">
            Most Borrowed Textbooks
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.most_borrowed_books} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE7DA" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="title" type="category" width={140} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="count" name="Borrows" fill="#065F46" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Monthly Borrowing Trends */}
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <h3 className="font-editorial text-base font-bold text-[#11221B] mb-3">
            Monthly Borrowing &amp; Return Trends
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthly_borrowing_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE7DA" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="borrowed" name="Issued" stroke="#064E3B" fill="#064E3B" fillOpacity={0.2} />
                <Area type="monotone" dataKey="returned" name="Returned" stroke="#C89B3C" fill="#C89B3C" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Overdue Returns Breakdown */}
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <h3 className="font-editorial text-base font-bold text-[#11221B] mb-3">
            On-Time vs Overdue Returns
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.overdue_returns}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE7DA" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Loans" radius={[6, 6, 0, 0]}>
                  {charts.overdue_returns.map((_, idx) => (
                    <Cell key={idx} fill={idx === 2 ? '#DC2626' : idx === 1 ? '#C89B3C' : '#065F46'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Fine Collection */}
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <h3 className="font-editorial text-base font-bold text-[#11221B] mb-3">
            Fine Collection Overview (₹)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.fine_collection}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDE7DA" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="amount" name="Amount (₹)" radius={[6, 6, 0, 0]}>
                  {charts.fine_collection.map((_, idx) => (
                    <Cell key={idx} fill={idx === 0 ? '#065F46' : idx === 1 ? '#DC2626' : '#C89B3C'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Book Inventory Status */}
        <div className="bg-white rounded-2xl p-5 border border-[#E7E0D3] shadow-sm">
          <h3 className="font-editorial text-base font-bold text-[#11221B] mb-3">
            Book Inventory Status (Physical Copies)
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.book_inventory_status}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={82}
                  label
                >
                  {charts.book_inventory_status.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
