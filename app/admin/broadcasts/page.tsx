'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function BroadcastsPage() {
  const [broadcasts, setBroadcasts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/broadcasts');
      const data = await res.json();
      setBroadcasts(data.broadcasts ?? []);
    } catch { setBroadcasts([]); } finally { setLoading(false); }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/broadcasts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, message }) });
    if (res.ok) { setTitle(''); setMessage(''); setStatus('Pengumuman terkirim.'); load(); }
    else setStatus('Gagal mengirim.');
  }

  if (loading) return <div>Memuat pengumuman...</div>;

  return (
    <div style={{ padding: '2rem 1rem', maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
        <Link href="/admin" style={{ color: '#08d9d6', fontWeight: 700, textDecoration: 'none', fontSize: '0.85rem' }}>← Kembali</Link>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Pengumuman Massal</h1>
      </div>
      <form onSubmit={send} style={{ background: '#fff', border: '1px solid #d5d8db', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem', display: 'grid', gap: '0.8rem' }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul pengumuman" required style={{ padding: '0.6rem 0.9rem', border: '1px solid #d5d8db', borderRadius: '8px', fontSize: '0.95rem' }} />
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Pesan untuk seluruh siswa..." rows={3} required style={{ padding: '0.6rem 0.9rem', border: '1px solid #d5d8db', borderRadius: '8px', fontSize: '0.95rem', fontFamily: 'inherit' }} />
        <button type="submit" style={{ padding: '0.6rem 1.5rem', background: '#ff2e63', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 700, cursor: 'pointer' }}>Kirim ke Seluruh Siswa</button>
        {status && <p style={{ color: status.startsWith('Gagal') ? '#d82555' : '#087d7b', fontSize: '0.82rem' }}>{status}</p>}
      </form>

      <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #d5d8db', borderRadius: '12px', overflow: 'hidden' }}>
        <thead>
          <tr style={{ background: '#f4f5f5' }}>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Judul</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Pesan</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Dikirim Oleh</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Waktu</th>
          </tr>
        </thead>
        <tbody>
          {broadcasts.length === 0 ? (
            <tr><td colSpan={4} style={{ padding: '1.5rem', color: '#777d86', textAlign: 'center' }}>Belum ada pengumuman.</td></tr>
          ) : (
            broadcasts.map((b) => (
              <tr key={b.id} style={{ borderBottom: '1px solid #edeef0' }}>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', fontWeight: 700 }}>{b.title}</td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', color: '#4d545f' }}>{b.message}</td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', color: '#4d545f' }}>{b.sent_by_name || b.sent_by}</td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', color: '#4d545f' }}>{b.sent_at}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
