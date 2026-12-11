'use client';

import { useEffect, useState } from 'react';
import { ensureStudentSession } from '@/lib/student-session-client';
import { useToast } from '@/components/Toast';
import styles from './LessonDiscussion.module.css';

type Discussion = {
  id: string;
  lesson_id: string;
  user_id: string;
  user_name: string;
  question_text: string;
  is_pinned: boolean;
  is_deleted: boolean;
  created_at: string;
  replies?: Array<{
    replier_id: string;
    replier_name: string;
    is_admin: boolean;
    reply_text: string;
    created_at: string;
  }>;
};

export default function LessonDiscussion({ lessonId }: { lessonId: string }) {
  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [question, setQuestion] = useState('');
  const [canPost, setCanPost] = useState(false);
  const [loading, setLoading] = useState(true);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const { showToast } = useToast();

  async function load() {
    setLoading(true);
    try {
      await ensureStudentSession();
      const response = await fetch(`/api/discussions?lessonId=${encodeURIComponent(lessonId)}`, { credentials: 'include' });
      const data = await response.json();
      if (!response.ok) return;
      setDiscussions(data.discussions ?? []);
      setCanPost(Boolean(data.can_post));
    } catch { /* silent */ }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [lessonId]);

  async function submitQuestion(event: React.FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (text.length < 3) return;

    const response = await fetch('/api/discussions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ lesson_id: lessonId, question_text: text }),
    });
    const data = await response.json();
    if (!response.ok) {
      showToast('error', data.error || 'Pertanyaan tidak dapat dikirim.');
      return;
    }
    setQuestion('');
    showToast('success', 'Pertanyaan terkirim.');
    await load();
  }

  async function submitReply(discussionId: string) {
    const text = replyText.trim();
    if (text.length < 1) return;

    const response = await fetch('/api/discussions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: discussionId, action: 'reply', reply_text: text }),
    });
    const data = await response.json();
    if (!response.ok) {
      showToast('error', data.error || 'Balasan tidak dapat dikirim.');
      return;
    }
    setReplyingTo(null);
    setReplyText('');
    showToast('success', 'Balasan terkirim.');
    await load();
  }

  async function togglePin(discussionId: string, isPinned: boolean) {
    const response = await fetch('/api/discussions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: discussionId, is_pinned: !isPinned }),
    });
    if (response.ok) {
      showToast('success', isPinned ? 'Diskusi diselepas.' : 'Diskusi disematkan.');
      await load();
    } else {
      showToast('error', 'Gagal mengubah status.');
    }
  }

  async function deleteDiscussion(discussionId: string) {
    if (!window.confirm('Hapus diskusi ini? Tindakan ini tidak bisa dibatalkan.')) return;
    const response = await fetch('/api/discussions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ id: discussionId, action: 'delete' }),
    });
    if (response.ok) {
      showToast('success', 'Diskusi dihapus.');
      await load();
    } else {
      showToast('error', 'Gagal menghapus.');
    }
  }

  function formatDate(dateString: string) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Baru saja';
    if (diffMins < 60) return `${diffMins}m lalu`;
    if (diffHours < 24) return `${diffHours}j lalu`;
    if (diffDays < 7) return `${diffDays}h lalu`;
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function getInitials(name: string) {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  }

  function getAvatarColor(name: string) {
    const colors = [
      'var(--accent-primary)', 'var(--accent-secondary)', 'var(--accent-info)',
      'var(--accent-warning)', 'var(--accent-success)', 'var(--accent-tertiary)'
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  }

  if (loading) {
    return (
      <section className={styles.skeleton} aria-label="Memuat diskusi">
        <div className={styles.skeletonItem} />
        <div className={styles.skeletonItem} />
        <div className={styles.skeletonItem} />
      </section>
    );
  }

  return (
    <section className={styles.section} aria-labelledby="discussion-title">
      <header className={styles.sectionHeader}>
        <h2 id="discussion-title" className={styles.sectionTitle}>Diskusi Materi</h2>
        <span className={styles.badge}>{discussions.length}</span>
      </header>

      {canPost && (
        <form onSubmit={submitQuestion} className={styles.questionForm} noValidate>
          <label htmlFor="lesson-question" className={styles.visuallyHidden}>Tulis pertanyaan</label>
          <textarea
            id="lesson-question"
            className={styles.questionInput}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Apa yang ingin Anda tanyakan tentang materi ini?"
            maxLength={2000}
            rows={3}
            required
          />
          <div className={styles.formFooter}>
            <span className={styles.charCount}>{question.length}/2000</span>
            <button type="submit" className={styles.btnPrimary} disabled={question.trim().length < 3}>
              Kirim Pertanyaan
            </button>
          </div>
        </form>
      )}

      <ul className={styles.discussionList} role="list" aria-label="Daftar diskusi">
        {discussions.length === 0 ? (
          <li className={styles.emptyState}>
            <svg className={styles.emptyIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <p className={styles.emptyText}>Belum ada pertanyaan</p>
            <p className={styles.emptySubtext}>Jadilah yang pertama bertanya tentang materi ini</p>
          </li>
        ) : (
          discussions.map((discussion) => (
            <li key={discussion.id} className={`${styles.discussionItem} ${discussion.is_pinned ? styles.pinned : ''}`}>
              <article className={styles.discussionCard}>
                <header className={styles.discussionHeader}>
                  <div className={styles.authorInfo}>
                    <span className={styles.avatar} style={{ backgroundColor: getAvatarColor(discussion.user_name) }}>
                      {getInitials(discussion.user_name)}
                    </span>
                    <div className={styles.authorMeta}>
                      <strong className={styles.authorName}>{discussion.user_name}</strong>
                      <time className={styles.timestamp} dateTime={discussion.created_at}>
                        {formatDate(discussion.created_at)}
                      </time>
                    </div>
                  </div>
                  {discussion.is_pinned && (
                    <span className={styles.pinBadge} title="Disematkan">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M12 17v5M9 12l3-3 3 3M15 9v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h4" />
                      </svg>
                    </span>
                  )}
                </header>
                <div className={styles.discussionContent}>
                  <p className={styles.questionText}>{discussion.question_text}</p>
                </div>

                {(discussion.replies ?? []).length > 0 && (
                  <div className={styles.repliesSection}>
                    {(discussion.replies ?? []).map((reply, index) => (
                      <div key={`${discussion.id}-${index}`} className={styles.reply}>
                        <div className={styles.replyHeader}>
                          <span className={styles.replyAvatar} style={{ backgroundColor: getAvatarColor(reply.replier_name) }}>
                            {getInitials(reply.replier_name)}
                          </span>
                          <div className={styles.replyAuthorMeta}>
                            <strong className={styles.replyAuthorName}>
                              {reply.replier_name}
                              {reply.is_admin && <span className={styles.adminBadge}>Admin</span>}
                            </strong>
                            <time className={styles.replyTimestamp} dateTime={reply.created_at}>
                              {formatDate(reply.created_at)}
                            </time>
                          </div>
                        </div>
                        <p className={styles.replyText}>{reply.reply_text}</p>
                      </div>
                    ))}
                  </div>
                )}

                {canPost && !discussion.is_deleted && (
                  <div className={styles.replyFormContainer}>
                    {replyingTo === discussion.id ? (
                      <form onSubmit={(e) => { e.preventDefault(); submitReply(discussion.id); }} className={styles.replyForm} noValidate>
                        <textarea
                          className={styles.replyInput}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Tulis balasan..."
                          rows={2}
                          maxLength={2000}
                          autoFocus
                          required
                        />
                        <div className={styles.replyFormFooter}>
                          <button type="button" className={styles.btnGhost} onClick={() => setReplyingTo(null)}>Batal</button>
                          <button type="submit" className={styles.btnPrimary} disabled={!replyText.trim()}>Balas</button>
                        </div>
                      </form>
                    ) : (
                      <button className={styles.replyTrigger} onClick={() => setReplyingTo(discussion.id)}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M3 10h10a8 8 0 0 1 8 8v2M3 10l6 6m-6-6l6-6" />
                        </svg>
                        Balas
                      </button>
                    )}
                  </div>
                )}
              </article>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
