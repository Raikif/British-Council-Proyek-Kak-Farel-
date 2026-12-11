'use client';

import { useEffect, useState } from 'react';
import { ensureStudentSession } from '@/lib/student-session-client';

type Notification = { id: string; title: string; message: string; sent_at: string; is_read: boolean };

async function studentFetch(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, { ...init, credentials: 'include' });
  if (response.status === 403) {
    throw new Error('Admin mode');
  }
  return response;
}

export default function StudentNotifications({ createGuestSession = false }: { createGuestSession?: boolean }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [adminMode, setAdminMode] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        if (createGuestSession && !await ensureStudentSession()) return;
        const response = await studentFetch('/api/student/notifications');
        if (!response.ok) return;
        const data = await response.json();
        setNotifications(data.notifications ?? []);
        setEnabled(true);
      } catch (error) {
        if (error instanceof Error && error.message === 'Admin mode') {
          setAdminMode(true);
        }
        setEnabled(false);
      }
    }
    void load();
  }, [createGuestSession]);

  async function markRead(notification: Notification) {
    if (notification.is_read) return;
    try {
      const response = await studentFetch('/api/student/notifications', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: notification.id }),
      });
      if (response.ok) {
        setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, is_read: true } : item));
      }
    } catch { /* ignore */ }
  }

  if (!enabled || adminMode) return null;
  const unreadCount = notifications.filter((item) => !item.is_read).length;

  return (
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={`Notifikasi${unreadCount ? `, ${unreadCount} belum dibaca` : ''}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.375rem',
          padding: '0.5rem 0.40rem 0.5rem 0.75rem',
          background: 'transparent',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-md)',
          color: 'var(--text-secondary)',
          fontSize: '0.8125rem',
          fontWeight: 500,
          cursor: 'pointer',
          transition: 'all var(--transition-fast)',
          justifyContent: 'center',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--bg-tertiary)';
          e.currentTarget.style.borderColor = 'var(--accent-secondary)';
          e.currentTarget.style.color = 'var(--text-primary)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.borderColor = 'var(--border-primary)';
          e.currentTarget.style.color = 'var(--text-secondary)';
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          style={{ flexShrink: 0 }}
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        <span>{unreadCount > 0 ? unreadCount : ''}</span>
      </button>
      {open && (
        <section aria-label="Notifikasi siswa" style={{ position: 'absolute', zIndex: 20, right: 0, top: 'calc(100% + 0.5rem)', width: 'min(22rem, calc(100vw - 2rem))', maxHeight: '24rem', overflowY: 'auto', padding: '0.75rem 1rem', background: 'var(--surface-primary, #fff)', color: 'var(--text-primary, #222)', border: '1px solid var(--border-primary, #ddd)', borderRadius: '6px', boxShadow: '0 12px 30px rgb(0 0 0 / 12%)' }}>
          {notifications.length === 0 ? <p>Tidak ada pengumuman.</p> : notifications.map((item) => (
            <article key={item.id} onClick={() => markRead(item)} style={{ padding: '0.7rem 0', borderBottom: '1px solid var(--border-primary, #ddd)', opacity: item.is_read ? 0.7 : 1, cursor: 'pointer' }}>
              <strong>{item.title}</strong>
              <p style={{ margin: '0.3rem 0' }}>{item.message}</p>
              <time dateTime={item.sent_at}>{new Date(item.sent_at).toLocaleDateString('id-ID')}</time>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
