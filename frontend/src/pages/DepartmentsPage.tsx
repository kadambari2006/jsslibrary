import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BookMarked, Layers } from 'lucide-react';
import { apiFetch } from '../api/client';
import type { Department } from '../types';

export const DepartmentsPage: React.FC = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Department[]>('/api/departments')
      .then(setDepartments)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-8">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] border border-[#065F46]/25 text-[#064E3B] text-xs font-semibold">
          <Layers className="w-3.5 h-3.5" /> Engineering Branches &amp; Subject Shelves
        </span>
        <h1 className="mt-3 font-editorial text-3xl font-bold text-[#11221B]">
          Academic Department Sections
        </h1>
        <p className="mt-1.5 text-sm text-[#52665E] max-w-2xl">
          Browse all 10 engineering departments and jump directly into any subject category across Semesters 1 through 8.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-52 rounded-2xl bg-white border border-[#E7E0D3] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {departments.map((d, i) => (
            <motion.div
              key={d.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="bg-white rounded-2xl border border-[#E7E0D3] p-6 shadow-sm hover:border-[#065F46] transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-md text-xs font-tabular font-semibold text-white"
                      style={{ backgroundColor: d.accent_color }}
                    >
                      {d.code}
                    </span>
                    <h2 className="mt-2 font-editorial text-xl font-bold text-[#11221B]">{d.name}</h2>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-[#064E3B] font-tabular">{d.book_count} Titles</div>
                    <div className="text-xs text-[#52665E] font-tabular">{d.available_book_count} Available</div>
                  </div>
                </div>
                <p className="mt-2 text-sm text-[#52665E] leading-relaxed">{d.description}</p>

                <div className="mt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52665E] mb-2">
                    Subject Categories
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {d.subjects.map((sub) => (
                      <Link
                        key={sub}
                        to={`/?department_id=${d.id}&subject=${encodeURIComponent(sub)}`}
                        className="px-2.5 py-1 rounded-lg bg-[#FAF7F2] hover:bg-[#ECFDF5] border border-[#E7E0D3] hover:border-[#065F46]/40 text-xs font-medium text-[#11221B] transition-colors"
                      >
                        {sub}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-[#F0EAE0] flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#52665E]">
                  <BookMarked className="w-3.5 h-3.5 text-[#C89B3C]" />
                  Semesters 1–8 supported
                </span>
                <Link
                  to={`/?department_id=${d.id}`}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#064E3B] hover:underline"
                >
                  Explore {d.code} Shelf <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
};
