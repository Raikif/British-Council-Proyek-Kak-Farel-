'use client';

import { useState } from 'react';
import { ensureStudentSession } from '@/lib/student-session-client';
import { useToast } from '@/components/Toast';
import styles from './CourseTestimonialForm.module.css';

export default function CourseTestimonialForm({ completionPercent }: { completionPercent: number }) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();

  if (completionPercent <= 80) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (review.trim().length < 10) return;

    setSubmitting(true);
    try {
      if (!await ensureStudentSession()) throw new Error('Sesi siswa tidak tersedia');
      const response = await fetch('/api/testimonials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ rating, review_text: review.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Ulasan tidak dapat dikirim.');
      }
      showToast('success', 'Ulasan dikirim untuk ditinjau.');
      setReview('');
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'Ulasan tidak dapat dikirim.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleStarClick(value: number) {
    setRating(value);
  }

  function handleStarKeyDown(event: React.KeyboardEvent, value: number) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setRating(value);
    }
    if (event.key === 'ArrowLeft' && value > 1) {
      event.preventDefault();
      setRating(value - 1);
    }
    if (event.key === 'ArrowRight' && value < 5) {
      event.preventDefault();
      setRating(value + 1);
    }
  }

  const remainingChars = 1200 - review.length;

  return (
    <section className={styles.section} aria-labelledby="review-title">
      <header className={styles.sectionHeader}>
        <h2 id="review-title" className={styles.sectionTitle}>Bagikan Ulasan Kursus</h2>
        <p className={styles.sectionSubtitle}>Pengalaman Anda membantu siswa lain menentukan kursus ini.</p>
      </header>

      <form onSubmit={submit} className={styles.form} noValidate>
        <fieldset className={styles.ratingField}>
          <legend className={styles.fieldLabel}>Rating <span className={styles.required}>*</span></legend>
          <div className={styles.starRating} role="radiogroup" aria-label="Rating 1-5 bintang">
            {[5, 4, 3, 2, 1].map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={rating === value}
                aria-label={`${value} dari 5 bintang`}
                onClick={() => handleStarClick(value)}
                onKeyDown={(e) => handleStarKeyDown(e, value)}
                className={`${styles.star} ${rating >= value ? styles.filled : ''}`}
                tabIndex={rating === value ? 0 : -1}
              >
                <svg className={styles.starIcon} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
              </button>
            ))}
          </div>
        </fieldset>

        <div className={styles.reviewField}>
          <label htmlFor="review-text" className={styles.fieldLabel}>
            Ulasan <span className={styles.required}>*</span>
          </label>
          <div className={styles.textareaWrapper}>
            <textarea
              id="review-text"
              className={styles.textarea}
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder="Tulis pengalaman belajar Anda... (min. 10 karakter, maks. 1200)"
              minLength={10}
              maxLength={1200}
              required
              rows={5}
            />
            <div className={styles.charCounter}>
              <span className={`${remainingChars < 50 ? styles.warning : ''}`}>
                {review.length}/1200
              </span>
            </div>
          </div>
        </div>

        <button type="submit" className={styles.btnPrimary} disabled={submitting || review.trim().length < 10}>
          {submitting ? (
            <>
              <svg className={styles.spinner} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round">
                  <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="1s" repeatCount="indefinite" />
                </path>
              </svg>
              Mengirim...
            </>
          ) : (
            'Kirim Ulasan'
          )}
        </button>

        <p className={styles.hint}>Ulasan akan ditinjau admin sebelum dipublikasikan.</p>
      </form>
    </section>
  );
}
