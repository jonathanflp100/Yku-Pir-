import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import type { AppNotification } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeMyNotifications,
} from '@/src/services/firebase/notifications';

export function NotificationBell() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = subscribeMyNotifications(firebaseUser.uid, setItems);
    return () => unsub();
  }, [firebaseUser]);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const unreadCount = items.filter((i) => !i.read).length;

  const handleSelect = async (item: AppNotification) => {
    if (firebaseUser && item.id && !item.read) {
      await markNotificationRead(firebaseUser.uid, item.id);
    }
    setOpen(false);
    if (item.link) {
      navigate(item.link);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label={t.phase3.notifications.title}
        className="relative w-10 h-10 rounded-xl bg-[#F5FAFA] border border-[#0E7C86]/15 flex items-center justify-center text-[#08324A] hover:bg-[#0E7C86]/10 transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4 text-[#0E7C86]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F28C28] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-[#0E7C86]/15 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#0E7C86]/10 flex items-center justify-between gap-2 bg-[#F5FAFA]/70">
            <span className="font-display text-sm font-bold text-[#08324A]">
              {t.phase3.notifications.title}
            </span>
            {unreadCount > 0 && firebaseUser && (
              <button
                type="button"
                onClick={() => markAllNotificationsRead(firebaseUser.uid, items)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0E7C86] hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {t.phase3.notifications.markAllRead}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#0E7C86]/10">
            {items.length === 0 ? (
              <p className="p-5 text-xs text-center text-[#08324A]/60">
                {t.phase3.notifications.empty}
              </p>
            ) : (
              items.slice(0, 20).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className={`w-full text-left px-4 py-3 hover:bg-[#F5FAFA] transition-colors cursor-pointer ${
                    !item.read ? 'bg-[#FFF6E6]/45' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#08324A]">{item.title}</p>
                    {!item.read && (
                      <span className="w-2 h-2 rounded-full bg-[#F28C28] shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-xs text-[#08324A]/75 mt-0.5 line-clamp-2">{item.body}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
