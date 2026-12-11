'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function TestimonialsPage() {
  const [testis, setTestis] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/testimonials');
      const data = await res.json();
      setTestis(data.testimonials ?? []);
    } catch { setTestis([]); } finally { setLoading(false); }
  }

  async function setStatus(id: string, status: string) {
    const res = await fetch('/api/testimonials', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) });
    if (res.ok) load();
  }

  if (loading) return <div>Memuat testimoni...</div>;

  return (
    <div style={{ padding: '2rem 1rem', maxWidth: 1000, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
        <Link href="/admin" style={{ color: '#08d9d6', fontWeight: 700, textDecoration: 'none', fontSize: '0.85rem' }}>← Kembali</Link>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Moderasi Testimoni</h1>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #d5d8db', borderRadius: '12px', overflow: 'hidden' }}>
        <thead>
          <tr style={{ background: '#f4f5f5' }}>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Siswa</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Rating</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Ulasan</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {testis.length === 0 ? (
            <tr><td colSpan={4} style={{ padding: '1.5rem', color: '#777d86', textAlign: 'center' }}>Belum ada testimoni.</td></tr>
          ) : (
            testis.map((t) => (
              <tr key={t.id} style={{ borderBottom: '1px solid #edeef0' }}>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem' }}>{t.user_name}</td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', fontWeight: 800, color: '#ff2e63' }}>{'★'.repeat(t.rating)}${'☆'.repeat(5 - t.rating)}</td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', color: '#4d545f' }}>{t.review_text}</td>
                <td style={{ padding: '0.8rem' }}>
                  <select value={t.status} onChange={(e) => setStatus(t.id, e.target.value)} style={{ padding: '0.3rem 0.5rem', borderRadius: '6px', border: '1px solid #d5d8db', fontSize: '0.78rem' }}>
                    <option value="pending">Menunggu tinjauan</option><option value="featured">Tampilkan</option><option value="hidden">Sembunyikan</option>
                  </select>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
