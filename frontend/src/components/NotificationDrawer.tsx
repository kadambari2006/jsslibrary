import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, Mail, MessageSquare, ShieldAlert, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { NotificationItem } from '../types';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ open, onClose }) => {
  const { user, refreshNotifications } = useAuth();
  const [channel, setChannel] = useState<'all' | 'in_app' | 'email' | 'sms'>('in_app');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ unread_count: number; items: NotificationItem[] }>(
        `/api/notifications?channel=${channel}`
      );
      setItems(res.items);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && user) {
      load();
    }
  }, [open, channel, user]);

  const markRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    refreshNotifications();
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    refreshNotifications();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-50"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-[#FAF7F2] shadow-2xl z-50 flex flex-col border-l border-[#E2D9C8]"
          >
            <div className="px-5 py-4 bg-[#064E3B] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-[#F6EBD0]" />
                <div>
                  <h3 className="font-editorial text-lg font-semibold leading-tight">Notification Centre</h3>
                  <p className="text-xs text-[#B9DDD0]">In-app alerts &amp; email/SMS simulator logs</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                aria-label="Close notifications"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2.5 bg-white border-b border-[#E7E0D3] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1">
                {(['in_app', 'email', 'sms', 'all'] as const).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => setChannel(ch)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                      channel === ch
                        ? 'bg-[#064E3B] text-white'
                        : 'bg-[#F2ECE1] text-[#3E524A] hover:bg-[#E5DDD0]'
                    }`}
                  >
                    {ch === 'in_app' ? 'In-App' : ch === 'email' ? 'Email Sim' : ch === 'sms' ? 'SMS Sim' : 'All'}
                  </button>
                ))}
              </div>
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#065F46] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark all read
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loading ? (
                <div className="text-center py-12 text-sm text-[#52665E]">Loading notifications...</div>
              ) : items.length === 0 ? (
                <div className="text-center py-14 px-6 bg-white rounded-2xl border border-[#E7E0D3]">
                  <Bell className="w-10 h-10 mx-auto text-[#C89B3C] mb-3 opacity-80" />
                  <p className="font-editorial font-semibold text-[#11221B]">All caught up</p>
                  <p className="text-xs text-[#52665E] mt-1">
                    No notifications found in this channel yet.
                  </p>
                </div>
              ) : (
                items.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => !n.is_read && markRead(n.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      n.is_read
                        ? 'bg-white border-[#E7E0D3]'
                        : 'bg-[#ECFDF5] border-[#065F46]/30 shadow-sm'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {n.channel === 'email' && <Mail className="w-3.5 h-3.5 text-[#065F46]" />}
                        {n.channel === 'sms' && <MessageSquare className="w-3.5 h-3.5 text-[#C89B3C]" />}
                        {n.type.includes('overdue') && <ShieldAlert className="w-3.5 h-3.5 text-red-600" />}
                        <span className="text-xs font-semibold text-[#11221B]">{n.title}</span>
                      </div>
                      {!n.is_read && (
                        <span className="w-2 h-2 rounded-full bg-[#064E3B] shrink-0 mt-1" />
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-[#3E524A] whitespace-pre-line leading-relaxed">
                      {n.message}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] text-[#52665E]">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F2ECE1] uppercase font-medium">
                        {n.channel} • {n.delivery_status}
                      </span>
                      <span className="font-tabular">
                        {new Date(n.created_at).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    {n.delivery_status === 'simulated' && n.delivery_detail && (
                      <p className="mt-1.5 text-[10px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded px-2 py-1">
                        {n.delivery_detail}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
