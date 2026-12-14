import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchApi } from '../api/client';
import { Bell, Check, Inbox } from 'lucide-react';

function relativeTime(value) {
  if (!value) return '';
  const then = new Date(value).getTime();
  const diff = Date.now() - then;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function NotificationBell() {
  const { currentUser, auditLogs } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const data = await fetchApi('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Notifications are non-critical; leave the previous list in place.
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load, auditLogs.length]);

  const markRead = async (notification) => {
    if (notification.isRead) return;
    try {
      await fetchApi(`/notifications/${notification.notificationId}/read`, { method: 'PUT' });
      setNotifications((prev) =>
        prev.map((item) =>
          item.notificationId === notification.notificationId ? { ...item, isRead: true } : item
        )
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch {
      // Ignore mark-read failures.
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) load();
        }}
        className="btn relative h-7 px-2"
        aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center bg-locked px-1 font-mono text-[9px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 border border-line bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="font-cond text-xs font-bold uppercase tracking-wide text-ink">
              Notifications
            </span>
            <span className="meta">{loading ? 'Syncing...' : `${unreadCount} unread`}</span>
          </div>

          {notifications.length === 0 ? (
            <div className="flex items-center gap-2 p-4 text-xs text-muted">
              <Inbox className="h-4 w-4" aria-hidden="true" />
              No notifications yet.
            </div>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.notificationId}>
                  <button
                    type="button"
                    onClick={() => markRead(notification)}
                    className={`flex w-full items-start gap-2 px-3 py-2 text-left transition-colors hover:bg-inset ${
                      notification.isRead ? 'opacity-60' : ''
                    }`}
                  >
                    <span
                      className={`mt-1 h-2 w-2 shrink-0 ${
                        notification.isRead ? 'bg-line' : 'bg-accent'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <strong className="text-[11px] font-bold text-ink">{notification.title}</strong>
                        <span className="meta shrink-0">{relativeTime(notification.createdAt)}</span>
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted">{notification.message}</span>
                    </span>
                    {!notification.isRead && (
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-running" aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
