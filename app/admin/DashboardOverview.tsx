import Link from 'next/link';
import type { AdminDashboardData } from '@/lib/course-data';
import styles from './admin.module.css';

interface DashboardOverviewProps {
  data: AdminDashboardData;
}

function formatStatus(status: string) {
  if (status === 'open') return 'Terbuka';
  if (status === 'closed') return 'Pendaftaran ditutup';
  if (status === 'maintenance') return 'Pemeliharaan';
  if (status === 'active') return 'Aktif';
  if (status === 'draft') return 'Draf';
  if (status === 'review') return 'Dalam peninjauan';
  return 'Belum diatur';
}

export function DashboardOverview({ data }: DashboardOverviewProps) {
  const lessonCount = data.modules.reduce(
    (total, module) => total + (Array.isArray(module.lessons) ? module.lessons.length : 0),
    0
  );
  const recentLessons = data.modules.flatMap((module) =>
    (Array.isArray(module.lessons) ? module.lessons : []).map((lesson) => ({
      ...lesson,
      moduleTitle: module.title,
    }))
  ).slice(0, 4);

  return (
    <div className={styles.dashboard}>
      <header className={styles.dashboardHeader}>
        <div>
          <p className={styles.dashboardEyebrow}>VOICING THE MUTE / ADMIN</p>
          <h1 className={styles.dashboardTitle}>Dashboard</h1>
          <p className={styles.dashboardSubtitle}>Ringkasan kursus dan aktivitas kurikulum.</p>
        </div>
        <div className={styles.headerActions}>
          <Link className={styles.btnSecondary} href="/">
            Lihat halaman kelas
          </Link>
          <Link className={styles.btnAdd} href="/admin/courses">
            Kelola kursus
          </Link>
        </div>
      </header>

      <section className={styles.courseOverview} aria-labelledby="course-title">
        <div className={styles.courseOverviewMain}>
          <div className={styles.courseStatusLine}>
            <span className={styles.statusDot} data-status={data.status || 'unset'} aria-hidden="true" />
            <span>{formatStatus(data.status)}</span>
            <span className={styles.statusDivider} aria-hidden="true" />
            <span>Kursus gratis</span>
          </div>
          <h2 id="course-title" className={styles.courseOverviewTitle}>{data.title}</h2>
          <p className={styles.courseOverviewCopy}>
            {data.subtitle || data.description || 'Kursus bahasa isyarat dan komunikasi inklusif.'}
          </p>
        </div>
        <div className={styles.courseOverviewAside}>
          <span className={styles.asideLabel}>Performa kursus</span>
          {data.rating > 0 ? (
            <>
              <strong className={styles.ratingValue}>{data.rating.toFixed(1)}<span> / 5</span></strong>
              <span className={styles.ratingCaption}>{data.reviewsCount} ulasan siswa</span>
            </>
          ) : (
            <>
              <strong className={styles.ratingValue}>—</strong>
              <span className={styles.ratingCaption}>Belum ada ulasan</span>
            </>
          )}
        </div>
      </section>

      <section className={styles.statsGrid} aria-label="Metrik kursus">
        <article className={styles.statCard}>
          <p className={styles.statLabel}>Bab kurikulum</p>
          <strong className={styles.statValue}>{data.modules.length}</strong>
          <span className={styles.statNote}>Total bab tersedia</span>
        </article>
        <article className={styles.statCard}>
          <p className={styles.statLabel}>Materi belajar</p>
          <strong className={styles.statValue}>{lessonCount}</strong>
          <span className={styles.statNote}>Video, bacaan, dan aktivitas</span>
        </article>
        <article className={styles.statCard}>
          <p className={styles.statLabel}>Peserta terdaftar</p>
          <strong className={styles.statValue}>{data.studentsCount.toLocaleString('id-ID')}</strong>
          <span className={styles.statNote}>Siswa kursus</span>
        </article>
      </section>

      <div className={styles.dashboardGrid}>
        <section className={styles.section} aria-labelledby="curriculum-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="curriculum-heading" className={styles.sectionTitle}>Struktur kurikulum</h2>
              <p className={styles.sectionDescription}>Bab dan materi pada kursus utama.</p>
            </div>
            <Link className={styles.sectionLink} href="/admin/courses">Kelola</Link>
          </div>
          {data.modules.length === 0 ? (
            <div className={styles.emptyState}>
              <strong>Belum ada bab kurikulum</strong>
              <span>Mulai dengan menambahkan struktur materi untuk kursus ini.</span>
            </div>
          ) : (
            <ol className={styles.moduleList}>
              {data.modules.map((module, index) => {
                const lessons = Array.isArray(module.lessons) ? module.lessons : [];
                return (
                  <li className={styles.moduleRow} key={module.id || `${module.title}-${index}`}>
                    <span className={styles.moduleIndex}>{String(index + 1).padStart(2, '0')}</span>
                    <div className={styles.moduleInfo}>
                      <strong>{module.title || `Bab ${index + 1}`}</strong>
                      <span>{module.description || `${lessons.length} materi belajar`}</span>
                    </div>
                    <span className={styles.moduleCount}>{lessons.length} materi</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className={styles.section} aria-labelledby="activity-heading">
          <div className={styles.sectionHeading}>
            <div>
              <h2 id="activity-heading" className={styles.sectionTitle}>Materi terbaru</h2>
              <p className={styles.sectionDescription}>Konten dari kurikulum yang tersimpan.</p>
            </div>
          </div>
          {recentLessons.length === 0 ? (
            <div className={styles.emptyState}>
              <strong>Belum ada materi belajar</strong>
              <span>Materi baru akan muncul di sini.</span>
            </div>
          ) : (
            <ul className={styles.lessonList}>
              {recentLessons.map((lesson, index) => (
                <li className={styles.lessonRow} key={lesson.id || `${lesson.title}-${index}`}>
                  <span className={styles.lessonMarker} aria-hidden="true" />
                  <div className={styles.lessonInfo}>
                    <strong>{lesson.title}</strong>
                    <span>{lesson.moduleTitle}</span>
                  </div>
                  <span className={styles.lessonType}>{lesson.type || 'materi'}</span>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.sectionFooter}>
            <span>Analitik siswa dan aktivitas komunitas belum terhubung.</span>
          </div>
        </section>
      </div>

      <section className={styles.quickLinks} aria-label="Akses cepat">
        <div>
          <span className={styles.quickLinksEyebrow}>LANGKAH BERIKUTNYA</span>
          <h2>Kelola pengalaman belajar</h2>
        </div>
        <div className={styles.quickLinksActions}>
          <Link href="/admin/courses">Atur informasi kursus</Link>
          <Link href="/#curriculum-panel">Pratinjau kurikulum</Link>
        </div>
      </section>
    </div>
  );
}
