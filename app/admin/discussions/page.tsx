'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function DiscussionsPage() {
  const [discs, setDiscs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/discussions');
      const data = await res.json();
      setDiscs(data.discussions ?? []);
    } catch { setDiscs([]); } finally { setLoading(false); }
  }

  async function togglePin(id: string, pinned: boolean) {
    const res = await fetch('/api/discussions', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, is_pinned: !pinned }) });
    if (res.ok) load();
  }

  async function remove(id: string) {
    if (!window.confirm('Hapus diskusi ini?')) return;
    const res = await fetch('/api/discussions', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
    if (res.ok) load();
  }

  async function sendReply(event: React.FormEvent, id: string) {
    event.preventDefault();
    const res = await fetch('/api/discussions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action: 'reply', reply_text: replyText }),
    });
    if (res.ok) {
      setReplyingId(null);
      setReplyText('');
      load();
    }
  }

  if (loading) return <div>Memuat diskusi...</div>;

  return (
    <div style={{ padding: '2rem 1rem', maxWidth: 1000, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
        <Link href="/admin" style={{ color: '#08d9d6', fontWeight: 700, textDecoration: 'none', fontSize: '0.85rem' }}>← Kembali</Link>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>Moderasi Diskusi</h1>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #d5d8db', borderRadius: '12px', overflow: 'hidden' }}>
        <thead>
          <tr style={{ background: '#f4f5f5' }}>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Materi</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Pertanyaan & balasan</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Oleh</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Pin</th>
            <th style={{ padding: '0.8rem', textAlign: 'left', fontSize: '0.7rem', fontWeight: 750, color: '#4d545f', letterSpacing: '0.08em' }}>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {discs.length === 0 ? (
            <tr><td colSpan={5} style={{ padding: '1.5rem', color: '#777d86', textAlign: 'center' }}>Belum ada diskusi.</td></tr>
          ) : (
            discs.map((d) => (
              <tr key={d.id} style={{ borderBottom: '1px solid #edeef0' }}>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', color: '#4d545f' }}>{d.lesson_id}</td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem' }}>
                  <p style={{ margin: 0 }}>{d.question_text}</p>
                  {(d.replies ?? []).map((reply: any, index: number) => (
                    <p key={`${d.id}-${index}`} style={{ margin: '0.55rem 0 0', color: '#52625f' }}>
                      <strong>{reply.is_admin ? `${reply.replier_name} · Admin resmi` : reply.replier_name}:</strong> {reply.reply_text}
                    </p>
                  ))}
                  {replyingId === d.id ? (
                    <form onSubmit={(event) => sendReply(event, d.id)} style={{ display: 'flex', gap: '0.5rem', marginTop: '0.65rem' }}>
                      <input autoFocus value={replyText} onChange={(event) => setReplyText(event.target.value)} maxLength={2000} required aria-label="Balasan admin" style={{ minWidth: 0, flex: 1, padding: '0.5rem', border: '1px solid #d5d8db', borderRadius: '6px' }} />
                      <button type="submit" disabled={!replyText.trim()}>Kirim</button>
                      <button type="button" onClick={() => setReplyingId(null)}>Batal</button>
                    </form>
                  ) : <button type="button" onClick={() => { setReplyingId(d.id); setReplyText(''); }} style={{ marginTop: '0.5rem' }}>Balas</button>}
                </td>
                <td style={{ padding: '0.8rem', fontSize: '0.86rem', color: '#4d545f' }}>{d.user_name}</td>
                <td style={{ padding: '0.8rem' }}><button onClick={() => togglePin(d.id, d.is_pinned)} style={{ padding: '0.2rem 0.5rem', borderRadius: '6px', border: 'none', background: d.is_pinned ? '#ff2e63' : '#d5d8db', color: '#fff', fontSize: '0.75rem', cursor: 'pointer' }}>{d.is_pinned ? 'Disematkan' : 'Sematkan'}</button></td>
                <td style={{ padding: '0.8rem' }}><button onClick={() => remove(d.id)} style={{ padding: '0.25rem 0.55rem', background: '#d82555', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer' }}>Hapus</button></td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
