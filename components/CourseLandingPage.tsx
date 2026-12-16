'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { type Course } from '@/lib/course-data';
import StudentNotifications from './StudentNotifications';
import AppInstallPrompt from './AppInstallPrompt';
import styles from './CourseLandingPage.module.css';

interface CourseLandingPageProps {
  course: Course;
}

type FeaturedTestimonial = { id: string; user_name: string; rating: number; review_text: string; created_at: string };

export default function CourseLandingPage({ course }: CourseLandingPageProps) {
  const [activeTab, setActiveTab] = useState<'curriculum' | 'instructor' | 'reviews' | 'includes'>('curriculum');
  const [expandedModule, setExpandedModule] = useState<string | null>(course.modules[0]?.id || null);
  const [testimonials, setTestimonials] = useState<FeaturedTestimonial[]>([]);
  const [testimonialRating, setTestimonialRating] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    fetch('/api/testimonials?public=1')
      .then((response) => response.json())
      .then((data) => {
        setTestimonials(data.testimonials ?? []);
        setTestimonialRating(Number(data.average_rating ?? 0));
      })
      .catch(() => setTestimonials([]));
  }, []);

  const visibleRating = testimonials.length ? testimonialRating : course.rating;
  const visibleReviewCount = testimonials.length || course.reviewsCount;

  const toggleModule = (moduleId: string) => {
    setExpandedModule(expandedModule === moduleId ? null : moduleId);
  };

  const completedLessons = course.modules.flatMap(m => m.lessons).filter(l => l.completed).length;
  const totalLessons = course.lessonsCount;
  const progress = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const firstModule = course.modules[0];
  const firstLesson = firstModule?.lessons[0];
  const firstLessonHref = firstModule && firstLesson
    ? `/course/${firstModule.id}/${firstLesson.id}`
    : '/#curriculum-panel';

  return (
    <div className={styles.page}>
      <header className={styles.siteHeader}>
        <div className={styles.siteHeaderInner}>
          <Link href="/" className={styles.siteBrand} aria-label="RuangKelas, beranda">
            <Image src="/logo.webp" alt="Logo" className={styles.siteBrandMark} width={34} height={34} />
            <span>ruangkelas<span>.</span></span>
          </Link>
          <nav className={styles.siteNav} aria-label="Navigasi kelas">
            <Link href="/">Beranda</Link>
            <Link href="#curriculum-panel">Kurikulum</Link>
          </nav>
          <button
            className={styles.mobileMenuToggle}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Buka menu"
            aria-expanded={mobileMenuOpen}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M3 12h18M3 6h18M3 18h18" />
            </svg>
          </button>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={styles.mobileNav}
            >
              <Link href="/" className={styles.mobileNavLink} onClick={() => setMobileMenuOpen(false)}>
                Beranda
              </Link>
              <Link href="#curriculum-panel" className={styles.mobileNavLink} onClick={() => setMobileMenuOpen(false)}>
                Kurikulum
              </Link>
            </motion.div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <StudentNotifications />
            <Link href={firstLessonHref} className={styles.headerCTA}>Mulai belajar</Link>
          </div>
        </div>
      </header>
      <header className={styles.hero}>
        <div className={styles.heroContent}>
          <div className={styles.heroMain}>
            <div className={styles.badgeRow}>
              {course.level && <span className={styles.levelBadge}>{course.level}</span>}
              {course.category && <span className={styles.categoryBadge}>{course.category}</span>}
              <span className={styles.freeBadge}>Gratis</span>
              {(visibleRating > 0 || visibleReviewCount > 0) && (
                <span className={styles.ratingBadge}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                  {visibleRating} ({visibleReviewCount.toLocaleString('id-ID')})
                </span>
              )}
            </div>
            <h1 className={styles.title}>{course.title}</h1>
            {course.subtitle && <p className={styles.subtitle}>{course.subtitle}</p>}
            {course.description && <p className={styles.description}>{course.description}</p>}
            {(course.duration || course.studentsCount > 0 || course.lessonsCount > 0 || course.language) && (
              <div className={styles.metaRow}>
                {course.duration && <div className={styles.metaItem}><span>{course.duration}</span></div>}
                {course.studentsCount > 0 && <div className={styles.metaItem}><span>{course.studentsCount.toLocaleString('id-ID')} siswa</span></div>}
                {course.lessonsCount > 0 && <div className={styles.metaItem}><span>{course.lessonsCount} pelajaran</span></div>}
                {course.language && <div className={styles.metaItem}><span>{course.language}</span></div>}
              </div>
            )}
            <div className={styles.ctaRow}>
              <Link className={styles.primaryCTA} href={firstLessonHref}>
                <span>Mulai Belajar Gratis</span>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </Link>
              <Link className={styles.secondaryCTA} href="#curriculum-panel">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" />
                </svg>
                <span>Lihat Pratinjau</span>
              </Link>
            </div>
            <p className={styles.guarantee}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Selamanya gratis • Akses seumur hidup • Sertifikat penyelesaian
            </p>
          </div>
          <div className={styles.heroSidebar}>
            <Image src="/ilustrasiHeroSection.webp" alt="Ilustrasi hero" className={styles.heroImage} width={380} height={420} />
          </div>
        </div>
      </header>

      <nav className={styles.tabNav} role="tablist" aria-label="Bagian kelas">
        <button
          role="tab"
          aria-selected={activeTab === 'curriculum'}
          aria-controls="curriculum-panel"
          className={`${styles.tab} ${activeTab === 'curriculum' ? styles.active : ''}`}
          onClick={() => setActiveTab('curriculum')}
        >
          Kurikulum
          <span className={styles.tabCount}>{course.lessonsCount} pelajaran</span>
        </button>
        {course.instructor.name && (
          <button
            role="tab"
            aria-selected={activeTab === 'instructor'}
            aria-controls="instructor-panel"
            className={`${styles.tab} ${activeTab === 'instructor' ? styles.active : ''}`}
            onClick={() => setActiveTab('instructor')}
          >
            Pengajar
          </button>
        )}
        {(visibleRating > 0 || visibleReviewCount > 0) && (
          <button
            role="tab"
            aria-selected={activeTab === 'reviews'}
            aria-controls="reviews-panel"
            className={`${styles.tab} ${activeTab === 'reviews' ? styles.active : ''}`}
            onClick={() => setActiveTab('reviews')}
          >
            Ulasan
            <span className={styles.tabCount}>{visibleReviewCount}</span>
          </button>
        )}
        {course.includes.length > 0 && (
          <button
            role="tab"
            aria-selected={activeTab === 'includes'}
            aria-controls="includes-panel"
            className={`${styles.tab} ${activeTab === 'includes' ? styles.active : ''}`}
            onClick={() => setActiveTab('includes')}
          >
            Apa yang Dapat
          </button>
        )}
      </nav>

      <AnimatePresence mode="wait">
        {activeTab === 'curriculum' && (
          <motion.div
            key="curriculum"
            id="curriculum-panel"
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={styles.tabPanel}
          >
            <CurriculumView
              modules={course.modules}
              expandedModule={expandedModule}
              onToggleModule={toggleModule}
            />
          </motion.div>
        )}
        {activeTab === 'instructor' && course.instructor.name && (
          <motion.div
            key="instructor"
            id="instructor-panel"
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={styles.tabPanel}
          >
            <InstructorProfile instructor={course.instructor} />
          </motion.div>
        )}
        {activeTab === 'reviews' && (visibleRating > 0 || visibleReviewCount > 0) && (
          <motion.div
            key="reviews"
            id="reviews-panel"
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={styles.tabPanel}
          >
            <ReviewsSection rating={visibleRating} count={visibleReviewCount} testimonials={testimonials} />
          </motion.div>
        )}
        {activeTab === 'includes' && course.includes.length > 0 && (
          <motion.div
            key="includes"
            id="includes-panel"
            role="tabpanel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={styles.tabPanel}
          >
            <IncludesSection items={course.includes} />
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={styles.footer}>
        <div className={styles.footerGrid}>
          {course.requirements.length > 0 && (
            <div>
              <h3>Persyaratan</h3>
              <ul>{course.requirements.map((req, i) => <li key={i}>{req}</li>)}</ul>
            </div>
          )}
          {course.whatYoullLearn.length > 0 && (
            <div>
              <h3>Apa yang Akan Dipelajari</h3>
              <ul>{course.whatYoullLearn.map((item, i) => <li key={i}>{item}</li>)}</ul>
            </div>
          )}
          {course.targetAudience.length > 0 && (
            <div>
              <h3>Untuk Siapa Kelas Ini</h3>
              <ul>{course.targetAudience.map((item, i) => <li key={i}>{item}</li>)}</ul>
            </div>
          )}
        </div>
        {course.lastUpdated && <p className={styles.lastUpdated}>Terbaru: {course.lastUpdated}</p>}
      </footer>
      <AppInstallPrompt />
    </div>
  );
}

function CurriculumView({
  modules,
  expandedModule,
  onToggleModule,
}: {
  modules: Course['modules'];
  expandedModule: string | null;
  onToggleModule: (id: string) => void;
}) {
  if (modules.length === 0) {
    return (
      <div className={styles.curriculum}>
        <p className={styles.moduleDescription}>Materi kelas belum ditambahkan.</p>
      </div>
    );
  }

  return (
    <div className={styles.curriculum}>
      {modules.map((module, moduleIndex) => (
        <motion.section
          key={module.id}
          className={styles.module}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: moduleIndex * 0.05 }}
        >
          <button
            className={styles.moduleHeader}
            onClick={() => onToggleModule(module.id)}
            aria-expanded={expandedModule === module.id}
          >
            <div className={styles.moduleNumber}>
              <span>{moduleIndex + 1}</span>
            </div>
            <div className={styles.moduleInfo}>
              <h3 className={styles.moduleTitle}>{module.title}</h3>
              <p className={styles.moduleDescription}>{module.description}</p>
            </div>
            <div className={styles.moduleMeta}>
              <span>{module.lessons.length} pelajaran</span>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className={`${styles.chevron} ${expandedModule === module.id ? styles.open : ''}`}
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>
          </button>

          <AnimatePresence>
            {expandedModule === module.id && (
              <motion.ul
                key={module.id}
                className={styles.lessonList}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
              >
                {module.lessons.map((lesson, lessonIndex) => (
                  <motion.li
                    key={lesson.id}
                    className={`${styles.lesson} ${lesson.completed ? styles.completed : ''} ${lesson.locked ? styles.locked : ''}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: lessonIndex * 0.03 }}
                  >
                    <div className={styles.lessonIcon}>
                      {lesson.completed ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : lesson.type === 'video' ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <polygon points="23 7 16 12 23 17 23 7" />
                          <rect x="1" y="5" width="15" height="14" rx="2" />
                        </svg>
                      ) : lesson.type === 'quiz' ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M9 12l2 2 4-4" />
                          <path d="M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9" />
                        </svg>
                      ) : lesson.type === 'assignment' ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                          <line x1="16" y1="13" x2="8" y2="13" />
                          <line x1="16" y1="17" x2="8" y2="17" />
                          <polyline points="10 9 9 9 8 9" />
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                        </svg>
                      )}
                      {lesson.locked && (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={styles.lockIcon}>
                          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      )}
                    </div>
                    <div className={styles.lessonContent}>
                      <div className={styles.lessonTitleRow}>
                        <h4 className={styles.lessonTitle}>{lesson.title}</h4>
                        <span className={styles.lessonDuration}>{lesson.duration}</span>
                      </div>
                      {lesson.description && (
                        <p className={styles.lessonDescription}>{lesson.description}</p>
                      )}
                      <div className={styles.lessonTags}>
                        <span className={`${styles.lessonType} ${styles[lesson.type]}`}>{lesson.type}</span>
                        {lesson.locked && <span className={styles.lockedTag}>Terkunci</span>}
                        {lesson.completed && <span className={styles.completedTag}>Selesai</span>}
                      </div>
                    </div>
                    {!lesson.locked && (
                      <Link
                        href={`/course/${module.id}/${lesson.id}`}
                        className={styles.lessonLink}
                        aria-label={`Mulai pelajaran: ${lesson.title}`}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                      </Link>
                    )}
                  </motion.li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </motion.section>
      ))}
    </div>
  );
}

function InstructorProfile({ instructor }: { instructor: Course['instructor'] }) {
  return (
    <div className={styles.instructorProfile}>
      <div className={styles.instructorHeader}>
        <div className={styles.instructorAvatar}>
          <Image
            src={instructor.avatar}
            alt={instructor.name}
            width={120}
            height={120}
            className={styles.avatarImage}
            priority
          />
        </div>
        <div className={styles.instructorInfo}>
          <h3>{instructor.name}</h3>
          <p className={styles.instructorTitle}>{instructor.title}</p>
          <div className={styles.instructorSocial}>
            {instructor.social.twitter && (
              <a href={instructor.social.twitter} target="_blank" rel="noopener noreferrer" className={styles.socialLink} aria-label="Twitter">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z" />
                </svg>
              </a>
            )}
            {instructor.social.linkedin && (
              <a href={instructor.social.linkedin} target="_blank" rel="noopener noreferrer" className={styles.socialLink} aria-label="LinkedIn">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                  <rect x="2" y="9" width="4" height="12" />
                  <circle cx="4" cy="4" r="2" />
                </svg>
              </a>
            )}
            {instructor.social.github && (
              <a href={instructor.social.github} target="_blank" rel="noopener noreferrer" className={styles.socialLink} aria-label="GitHub">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" />
                </svg>
              </a>
            )}
            {instructor.social.website && (
              <a href={instructor.social.website} target="_blank" rel="noopener noreferrer" className={styles.socialLink} aria-label="Website">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </a>
            )}
          </div>
        </div>
      </div>
      <div className={styles.instructorBio}>
        <p>{instructor.bio}</p>
      </div>
    </div>
  );
}

function ReviewsSection({ rating, count, testimonials }: { rating: number; count: number; testimonials: FeaturedTestimonial[] }) {
  const stars = [1, 2, 3, 4, 5].map(star => (
    <svg
      key={star}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={star <= Math.round(rating) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      className={styles.star}
    >
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  ));

  return (
    <div className={styles.reviews}>
      <div className={styles.reviewsSummary}>
        <div className={styles.ratingOverview}>
          <span className={styles.bigRating}>{rating.toFixed(1)}</span>
          <div className={styles.stars}>{stars}</div>
          <p className={styles.reviewCount}>{count.toLocaleString('id-ID')} ulasan</p>
        </div>
        <div className={styles.ratingBars}>
          {[5, 4, 3, 2, 1].map(star => (
            <div key={star} className={styles.ratingBar}>
              <span>{star}★</span>
              <div className={styles.barTrack}>
                <div
                  className={styles.barFill}
                  style={{ width: `${(rating / 5) * 100}%` }}
                />
              </div>
              <span>{Math.round((rating / 5) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className={styles.reviewsList}>
        {testimonials.map((review) => (
          <article key={review.id} className={styles.reviewCard}>
            <div className={styles.reviewHeader}>
              <div className={styles.reviewer}>
                <div className={styles.reviewerAvatar}>
                  {review.user_name.split(' ').map(n => n[0]).join('')}
                </div>
                <div>
                  <strong>{review.user_name}</strong>
                  <span className={styles.reviewDate}>{new Date(review.created_at).toLocaleDateString('id-ID')}</span>
                </div>
              </div>
              <div className={styles.reviewStars}>
                {[1, 2, 3, 4, 5].map(s => (
                  <svg key={s} width="14" height="14" viewBox="0 0 24 24" fill={s <= review.rating ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                  </svg>
                ))}
              </div>
            </div>
            <p className={styles.reviewText}>{review.review_text}</p>
          </article>
        ))}
        {testimonials.length === 0 && <p>Belum ada ulasan yang ditampilkan.</p>}
      </div>
    </div>
  );
}

function IncludesSection({ items }: { items: string[] }) {
  return (
    <div className={styles.includes}>
      <ul className={styles.includesGrid}>
        {items.map((item, i) => (
          <motion.li
            key={i}
            className={styles.includeCard}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{item}</span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
