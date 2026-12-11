'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminLayout from '@/components/AdminLayout';
import { useToast } from '@/components/Toast';
import styles from './metadata.module.css';

export default function MetadataPage() {
  const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<any>(null);
  const { showToast } = useToast();

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/course');
      const data = await res.json();
      const m = data.course?.metadata ?? {};
      setMeta(m);
      setForm({
        title: m.title ?? '',
        subtitle: m.subtitle ?? '',
        description: m.description ?? '',
        banner_url: m.banner_url ?? '',
        trailer_video_url: m.trailer_video_url ?? '',
        status: m.status ?? 'open',
        meta_title: m.seo?.meta_title ?? '',
        meta_description: m.seo?.meta_description ?? '',
        keywords: Array.isArray(m.seo?.keywords) ? m.seo.keywords.join(', ') : '',
        required_completion_percentage: String(m.graduation_rules?.required_completion_percentage ?? 100),
        minimum_average_score: String(m.graduation_rules?.minimum_average_score ?? 80),
      });
      setLoading(false);
    })();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const keywords = form.keywords.split(',').map((k: string) => k.trim()).filter(Boolean);
    try {
      const res = await fetch('/api/course', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metadata: {
            title: form.title,
            subtitle: form.subtitle,
            description: form.description,
            banner_url: form.banner_url,
            trailer_video_url: form.trailer_video_url,
            status: form.status,
            seo: { meta_title: form.meta_title, meta_description: form.meta_description, keywords },
            graduation_rules: {
              required_completion_percentage: Number(form.required_completion_percentage),
              minimum_average_score: Number(form.minimum_average_score),
            },
          },
        }),
      });
      if (res.ok) {
        showToast('success', 'Metadata berhasil disimpan.');
      } else {
        const err = await res.json();
        showToast('error', err.error || 'Gagal menyimpan metadata.');
      }
    } catch {
      showToast('error', 'Terjadi kesalahan jaringan.');
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className={styles.loading}>Memuat metadata...</div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className={styles.metadataPage}>
        <header className={styles.metadataHeader}>
          <div>
            <p className={styles.metadataEyebrow}>VOICING THE MUTE / ADMIN</p>
            <h1 className={styles.metadataTitle}>Metadata Kursus</h1>
            <p className={styles.metadataSubtitle}>
              Kelola identitas, aset media, SEO, status operasional, dan aturan kelulusan.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Link className={styles.btnSecondary} href="/">
              Lihat halaman kelas
            </Link>
          </div>
        </header>

        <section className={styles.section} aria-labelledby="identity-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="identity-heading" className={styles.sectionTitle}>Identitas Kursus</h2>
              <p className={styles.sectionDescription}>Judul, sub-judul, dan deskripsi yang ditampilkan di halaman landing.</p>
            </div>
          </div>
          <div className={styles.sectionContent}>
            <div className={styles.fieldGroup}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="title">Judul Kursus</label>
                <input
                  id="title"
                  type="text"
                  className={styles.fieldInput}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Voicing The Mute"
                  required
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="subtitle">Sub-judul / Slogan</label>
                <input
                  id="subtitle"
                  type="text"
                  className={styles.fieldInput}
                  value={form.subtitle}
                  onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  placeholder="Belajar bahasa isyarat dan komunikasi inklusif"
                />
              </div>
              <div className={styles.field} style={{ gridColumn: '1 / -1' }}>
                <label className={styles.fieldLabel} htmlFor="description">Deskripsi Lengkap</label>
                <textarea
                  id="description"
                  className={styles.fieldTextarea}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Deskripsi kursus yang akan ditampilkan di halaman landing..."
                />
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="media-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="media-heading" className={styles.sectionTitle}>Aset Media Promosi</h2>
              <p className={styles.sectionDescription}>URL banner/thumbnail dan trailer video untuk halaman landing dan sosial media.</p>
            </div>
          </div>
          <div className={styles.sectionContent}>
            <div className={styles.fieldGroup}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="banner_url">URL Banner / Thumbnail</label>
                <input
                  id="banner_url"
                  type="url"
                  className={styles.fieldInput}
                  value={form.banner_url}
                  onChange={(e) => setForm({ ...form, banner_url: e.target.value })}
                  placeholder="https://example.com/banner.jpg"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="trailer_video_url">URL Trailer / Preview Video</label>
                <input
                  id="trailer_video_url"
                  type="url"
                  className={styles.fieldInput}
                  value={form.trailer_video_url}
                  onChange={(e) => setForm({ ...form, trailer_video_url: e.target.value })}
                  placeholder="https://youtube.com/watch?v=... atau URL video langsung"
                />
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="seo-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="seo-heading" className={styles.sectionTitle}>Metadata SEO</h2>
              <p className={styles.sectionDescription}>Optimasi mesin pencari dan pratinjau sosial media.</p>
            </div>
          </div>
          <div className={styles.sectionContent}>
            <div className={styles.fieldGroup}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="meta_title">Meta Title</label>
                <input
                  id="meta_title"
                  type="text"
                  className={styles.fieldInput}
                  value={form.meta_title}
                  onChange={(e) => setForm({ ...form, meta_title: e.target.value })}
                  placeholder="Voicing The Mute | Kursus Bahasa Isyarat"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="meta_description">Meta Description</label>
                <textarea
                  id="meta_description"
                  className={styles.fieldTextarea}
                  value={form.meta_description}
                  onChange={(e) => setForm({ ...form, meta_description: e.target.value })}
                  placeholder="Pelajari bahasa isyarat Indonesia dengan metode interaktif..."
                  rows={2}
                />
              </div>
              <div className={styles.field} style={{ gridColumn: '1 / -1' }}>
                <label className={styles.fieldLabel} htmlFor="keywords">Keywords (pisahkan koma)</label>
                <input
                  id="keywords"
                  type="text"
                  className={styles.fieldInput}
                  value={form.keywords}
                  onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                  placeholder="bahasa isyarat, inklusi, aksesibilitas, kursus online"
                />
              </div>
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="status-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="status-heading" className={styles.sectionTitle}>Status Operasional & Kelulusan</h2>
              <p className={styles.sectionDescription}>Kontrol ketersediaan kursus dan aturan kelulusan siswa.</p>
            </div>
          </div>
          <div className={styles.sectionContent}>
            <div className={styles.fieldGroup}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="status">Status Kursus</label>
                <select
                  id="status"
                  className={styles.fieldSelect}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="open" className={styles.statusOpen}>Terbuka untuk pendaftaran</option>
                  <option value="closed" className={styles.statusClosed}>Pendaftaran ditutup</option>
                  <option value="maintenance" className={styles.statusMaintenance}>Pemeliharaan</option>
                </select>
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="required_completion_percentage">Persentase Minimal Penyelesaian (%)</label>
                <input
                  id="required_completion_percentage"
                  type="number"
                  min="0"
                  max="100"
                  className={styles.fieldInput}
                  value={form.required_completion_percentage}
                  onChange={(e) => setForm({ ...form, required_completion_percentage: e.target.value })}
                />
              </div>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor="minimum_average_score">Nilai Rata-rata Minimal Lulus</label>
                <input
                  id="minimum_average_score"
                  type="number"
                  min="0"
                  max="100"
                  className={styles.fieldInput}
                  value={form.minimum_average_score}
                  onChange={(e) => setForm({ ...form, minimum_average_score: e.target.value })}
                />
              </div>
            </div>
          </div>
        </section>

        <div className={styles.formActions}>
          <button type="submit" className={styles.btnPrimary} form="metadata-form">
            Simpan Metadata
          </button>
        </div>

        <form id="metadata-form" onSubmit={save} style={{ display: 'none' }} />
      </div>
    </AdminLayout>
  );
}
