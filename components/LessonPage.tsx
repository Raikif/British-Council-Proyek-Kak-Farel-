'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { marked } from 'marked';
import { useParams, useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { type Course, type Module, type Lesson } from '@/lib/course-data';
import { ensureStudentSession } from '@/lib/student-session-client';
import LessonDiscussion from './LessonDiscussion';
import CourseTestimonialForm from './CourseTestimonialForm';
import StudentNotifications from './StudentNotifications';
import PptViewer from './PptViewer';
import { useToast } from '@/components/Toast';
import styles from './LessonPage.module.css';

interface LessonPageProps {
  course: Course;
}

function getVideoEmbedUrl(value: string) {
  try {
    const url = new URL(value);
    if (['youtu.be', 'youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      const videoId = url.hostname === 'youtu.be'
        ? url.pathname.slice(1)
        : url.pathname === '/watch'
          ? url.searchParams.get('v')
          : url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
      return videoId && /^[a-zA-Z0-9_-]+$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}`
        : null;
    }
    if (url.hostname === 'vimeo.com' || url.hostname.endsWith('.vimeo.com')) {
      const videoId = url.pathname.match(/\/(\d+)/)?.[1];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : null;
    }
  } catch { return null; }
  return null;
}

export default function LessonPage({ course }: LessonPageProps) {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const moduleId = params.moduleId as string;
  const lessonId = params.lessonId as string;

const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expandedModules, setExpandedModules] = useState<string[]>(
    course.modules.map(m => m.id)
  );
  
  // Initialize completedLessons from localStorage synchronously to prevent flash
  const getInitialCompleted = () => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(`completed-${course.id}`);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  };
  
  const [completedLessons, setCompletedLessons] = useState<string[]>(getInitialCompleted);
  const [gameHtml, setGameHtml] = useState<string>('');
  const [gameLoaded, setGameLoaded] = useState(false);
  const [gameHeight, setGameHeight] = useState(600);
  const [adminModeDetected, setAdminModeDetected] = useState(false);
  const [adminBannerDismissed, setAdminBannerDismissed] = useState(false);
  const gameFrameRef = useRef<HTMLIFrameElement>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number | string>>({});
  const [quizResult, setQuizResult] = useState<{ score: number; isPassed: boolean } | null>(null);
  const [quizSubmitting, setQuizSubmitting] = useState(false);

  // Computed: number of answered questions for progress bar
  const quizAnswerCount = Object.keys(quizAnswers).filter(
    key => quizAnswers[Number(key)] !== undefined && quizAnswers[Number(key)] !== ''
  ).length;
  const [videoProgress, setVideoProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const { showToast } = useToast();

  async function studentFetch(input: RequestInfo | URL, init?: RequestInit) {
    const response = await fetch(input, { ...init, credentials: 'include' });
    if (response.status === 403) {
      setAdminModeDetected(true);
      throw new Error('Admin mode');
    }
    return response;
  }

  const currentModule = course.modules.find(m => m.id === moduleId);
  const currentLesson = currentModule?.lessons.find(l => l.id === lessonId);
  const videoEmbedUrl = currentLesson?.videoUrl ? getVideoEmbedUrl(currentLesson.videoUrl) : null;
  const directVideoUrl = currentLesson?.videoUrl && !videoEmbedUrl ? currentLesson.videoUrl : null;
  const allLessons = course.modules.flatMap(m => m.lessons);
  const currentLessonIndex = allLessons.findIndex(l => l.id === lessonId);
  const prevLesson = currentLessonIndex > 0 ? allLessons[currentLessonIndex - 1] : null;
  const nextLesson = currentLessonIndex < allLessons.length - 1 ? allLessons[currentLessonIndex + 1] : null;
  const lessonIsLocked = (lesson: Lesson) => {
    if (!lesson.requirePrevious) return false;
    const index = allLessons.findIndex(item => item.id === lesson.id);
    return index > 0 && !completedLessons.includes(allLessons[index - 1].id);
  };

  const getLessonHref = (lesson: Lesson | null) => {
    if (!lesson) return '/';
    const lessonModule = course.modules.find(module => module.lessons.some(item => item.id === lesson.id));
    return lessonModule ? `/course/${lessonModule.id}/${lesson.id}` : '/';
  };

  const moduleIndex = course.modules.findIndex(m => m.id === moduleId);
  const lessonIndex = currentModule?.lessons.findIndex(l => l.id === lessonId) ?? 0;

  useEffect(() => {
    let active = true;
    async function loadProgress() {
      try {
        if (!await ensureStudentSession()) return;
        const response = await studentFetch('/api/student/progress');
        if (!response.ok) return;
        const data = await response.json();
        if (active && Array.isArray(data.completed_lesson_ids)) {
          setCompletedLessons(data.completed_lesson_ids);
          localStorage.setItem(`completed-${course.id}`, JSON.stringify(data.completed_lesson_ids));
        }
      } catch (error) {
        if (error instanceof Error && error.message === 'Admin mode') return;
        // Already initialized from localStorage, just sync when server available
      }
    }
    void loadProgress();
    return () => { active = false; };
  }, [course.id]);

  useEffect(() => {
    if (currentLesson?.type !== 'game' && currentLesson?.type !== 'quiz') return;
    async function loadGame() {
      try {
        if (!await ensureStudentSession()) throw new Error('Sesi siswa tidak tersedia');
        if (currentLesson?.type === 'game') {
          const res = await fetch(`/api/curriculum/${moduleId}/${lessonId}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Game tidak tersedia');
          setGameHtml(data.lesson?.content?.raw_html_game ?? '');
        }
      } catch { setGameHtml(''); }
    }
    void loadGame();

    if (currentLesson?.type !== 'game') return;
    async function onMessage(event: MessageEvent) {
      if (event.source !== gameFrameRef.current?.contentWindow || !event.data) return;
      
      // Handle game height resize
      if (event.data.type === 'VTM_GAME_RESIZE' && typeof event.data.height === 'number') {
        setGameHeight(event.data.height);
        return;
      }
      
      if (event.data.type !== 'VTM_GAME_REPORT') return;
      if (!Number.isInteger(event.data.score) || event.data.score < 0 || event.data.score > 100) return;
      try {
        const response = await studentFetch('/api/student/save-game-report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            module_id: moduleId,
            lesson_id: lessonId,
            score: event.data.score,
            feedback_log: event.data.feedback_log,
          }),
        });
        if (!response.ok) return;
        const report = await response.json();
        setGameLoaded(true);
        if (report.is_passed) markLocallyComplete(lessonId);
      } catch (error) {
        if (error instanceof Error && error.message === 'Admin mode') return;
        setGameLoaded(false);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [moduleId, lessonId, currentLesson?.type, course.id]);

  const updateCompletion = useCallback(async (lessonId: string, completed: boolean) => {
    const lessonModule = course.modules.find(module => module.lessons.some(lesson => lesson.id === lessonId));
    if (!lessonModule) return;
    try {
      if (!await ensureStudentSession()) return;
      const response = await studentFetch('/api/student/progress', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module_id: lessonModule.id, lesson_id: lessonId, completed }),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Gagal memperbarui progres' }));
        if (errorData.error?.includes('mode admin')) {
          setAdminModeDetected(true);
          return;
        }
        showToast('error', errorData.error || 'Gagal memperbarui progres');
        return;
      }
      const data = await response.json();
      setCompletedLessons(data.completed_lesson_ids);
      localStorage.setItem(`completed-${course.id}`, JSON.stringify(data.completed_lesson_ids));
      showToast('success', completed ? 'Materi ditandai selesai' : 'Materi ditandai belum selesai');
    } catch (error) {
      if (error instanceof Error && error.message === 'Admin mode') {
        setAdminModeDetected(true);
        return;
      }
      showToast('error', error instanceof Error ? error.message : 'Terjadi kesalahan jaringan');
    }
  }, [course.id, course.modules, showToast]);

  const toggleComplete = useCallback((lessonId: string) => {
    void updateCompletion(lessonId, !completedLessons.includes(lessonId));
  }, [completedLessons, updateCompletion]);

  const markComplete = useCallback((lessonId: string) => updateCompletion(lessonId, true), [updateCompletion]);

  const markLocallyComplete = useCallback((lessonId: string) => {
    setCompletedLessons((previous) => {
      if (previous.includes(lessonId)) return previous;
      const next = [...previous, lessonId];
      localStorage.setItem(`completed-${course.id}`, JSON.stringify(next));
      return next;
    });
  }, [course.id]);

  useEffect(() => {
    setQuizAnswers({});
    setQuizResult(null);
  }, [lessonId]);

  async function submitQuiz() {
    const questions = currentLesson?.quizQuestions ?? [];
    if (!questions.length || questions.some((_, index) => quizAnswers[index] === undefined)) return;
    setQuizSubmitting(true);
    setQuizResult(null);
    try {
      if (!await ensureStudentSession()) throw new Error('Sesi siswa tidak tersedia');
      const response = await fetch('/api/student/save-game-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          module_id: moduleId,
          lesson_id: lessonId,
          answers: questions.map((_, index) => quizAnswers[index]),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Jawaban belum tersimpan');
      setQuizResult({ score: Number(data.score), isPassed: Boolean(data.is_passed) });
      if (data.is_passed) markLocallyComplete(lessonId);
    } catch {
      setQuizResult({ score: 0, isPassed: false });
    } finally {
      setQuizSubmitting(false);
    }
  }

  const isCompleted = currentLesson?.id && completedLessons.includes(currentLesson.id);

  const handleVideoTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = e.currentTarget;
    setCurrentTime(video.currentTime);
    setVideoProgress((video.currentTime / video.duration) * 100);
  };

  const handleVideoLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    setDuration(e.currentTarget.duration);
  };

  const handleVideoEnded = async () => {
    setIsPlaying(false);
    if (currentLesson?.id) {
      await markComplete(currentLesson.id);
    }
    if (nextLesson) {
      router.push(getLessonHref(nextLesson));
    }
  };

  const formatTime = (seconds: number) => {
    if (isNaN(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const toggleModuleExpanded = (id: string) => {
    setExpandedModules(prev =>
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  const navigateToLesson = (moduleId: string, lessonId: string) => {
    router.push(`/course/${moduleId}/${lessonId}`);
    setSidebarOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = e.key;
    switch (key) {
      case ' ':
      case 'k':
        e.preventDefault();
        setIsPlaying(prev => !prev);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        setCurrentTime(prev => Math.max(0, prev - 10));
        break;
      case 'ArrowRight':
        e.preventDefault();
        setCurrentTime(prev => Math.min(duration, prev + 10));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setVolume(prev => Math.min(1, prev + 0.1));
        break;
      case 'ArrowDown':
        e.preventDefault();
        setVolume(prev => Math.max(0, prev - 0.1));
        break;
      case 'm':
        setIsMuted(prev => !prev);
        break;
      case 'f':
        setFullscreen(prev => !prev);
        break;
      case 'n':
        if (nextLesson && !lessonIsLocked(nextLesson)) {
          router.push(getLessonHref(nextLesson));
        }
        break;
      case 'p':
        if (prevLesson) {
          router.push(getLessonHref(prevLesson));
        }
        break;
    }
  };

  const handleGlobalKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    
    switch (e.key) {
      case ' ':
      case 'k':
        e.preventDefault();
        setIsPlaying(prev => !prev);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        setCurrentTime(prev => Math.max(0, prev - 10));
        break;
      case 'ArrowRight':
        e.preventDefault();
        setCurrentTime(prev => Math.min(duration, prev + 10));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setVolume(prev => Math.min(1, prev + 0.1));
        break;
      case 'ArrowDown':
        e.preventDefault();
        setVolume(prev => Math.max(0, prev - 0.1));
        break;
      case 'm':
        setIsMuted(prev => !prev);
        break;
      case 'f':
        setFullscreen(prev => !prev);
        break;
      case 'n':
        if (nextLesson && !lessonIsLocked(nextLesson)) {
          router.push(getLessonHref(nextLesson));
        }
        break;
      case 'p':
        if (prevLesson) {
          router.push(getLessonHref(prevLesson));
        }
        break;
    }
  };

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [duration, nextLesson, prevLesson]);

  const moduleProgress = currentModule ? {
    completed: currentModule.lessons.filter(l => completedLessons.includes(l.id)).length,
    total: currentModule.lessons.length,
  } : { completed: 0, total: 0 };

  const courseProgress = {
    completed: completedLessons.length,
    total: allLessons.length,
  };

  if (!currentModule || !currentLesson) {
    return (
      <div className={styles.notFound}>
        <h1>Pelajaran tidak ditemukan</h1>
        <Link href="/">Kembali ke kelas</Link>
      </div>
    );
  }

  if (lessonIsLocked(currentLesson)) {
    const prevLessonHref = prevLesson ? getLessonHref(prevLesson) : null;
    return (
      <section className={styles.lockedLesson} aria-labelledby="locked-title">
        <div className={styles.lockedCard}>
          <div className={styles.lockedIcon}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h1 id="locked-title" className={styles.lockedTitle}>Materi Terkunci</h1>
          <p className={styles.lockedDescription}>
            Materi ini hanya bisa diakses setelah menyelesaikan materi sebelumnya.
          </p>
          <p className={styles.lockedHint}>
            Selesaikan <strong>{prevLesson?.title || 'materi sebelumnya'}</strong> untuk membuka akses.
          </p>
          {prevLesson && (
            <Link href={getLessonHref(prevLesson)} className={styles.lockedAction}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Kembali ke materi sebelumnya
            </Link>
          )}
        </div>
      </section>
    );
  }

  const lessonTypeLabel = currentLesson.type === 'quiz'
    ? 'Kuis'
    : currentLesson.type === 'assignment'
      ? 'Tugas'
      : currentLesson.type === 'reading'
        ? 'Bacaan'
        : currentLesson.type === 'file'
          ? 'Dokumen'
          : currentLesson.type === 'game'
            ? 'Game'
            : 'Video';

  return (
    <div className={styles.page} onKeyDown={handleKeyDown}>
      <header className={styles.header}>
        <button
          className={styles.menuToggle}
          onClick={() => setSidebarOpen(true)}
          aria-label="Buka materi kelas"
          aria-expanded={sidebarOpen}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <div className={styles.headerTitle}>
          <Link className={styles.courseTitle} href="/">{course.title}</Link>
          <span className={styles.moduleTitle}>{currentModule.title}</span>
        </div>
        <div className={styles.headerActions}>
          <StudentNotifications createGuestSession />
          <Link href="/" className={styles.backButton}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            <span>Kembali ke kelas</span>
          </Link>
          <div className={styles.progressRing} role="img" aria-label={`Progres kelas: ${Math.round((courseProgress.completed / courseProgress.total) * 100)}%`}>
            <svg width="48" height="48" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="var(--border-primary)"
                strokeWidth="4"
              />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${(courseProgress.completed / courseProgress.total) * 125.66} 125.66`}
                strokeDashoffset="125.66"
                transform="rotate(-90 24 24)"
                style={{ transition: 'stroke-dasharray 0.3s ease' }}
              />
              <text x="24" y="26" textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--text-primary)">
                {Math.round((courseProgress.completed / courseProgress.total) * 100)}%
              </text>
            </svg>
          </div>
        </div>
      </header>

      {adminModeDetected && !adminBannerDismissed && (
        <div className={styles.adminBanner} role="alert">
          <div className={styles.adminBannerContent}>
            <svg className={styles.adminBannerIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            <div className={styles.adminBannerText}>
              <strong>Keluar dari mode admin terlebih dahulu</strong>
              <p>Anda masuk sebagai admin. Fitur siswa (progres, diskusi, kuis) tidak tersedia di mode ini.</p>
            </div>
          </div>
          <div className={styles.adminBannerActions}>
            <form action="/api/auth/logout" method="POST">
              <button type="submit" className={styles.adminBannerBtn}>Keluar & Masuk sebagai Siswa</button>
            </form>
            <button type="button" className={styles.adminBannerClose} onClick={() => setAdminBannerDismissed(true)} aria-label="Tutup peringatan">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 4l12 12M16 4l-12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      <div className={styles.layout}>
        <aside
          className={`${styles.sidebar} ${sidebarOpen ? styles.open : ''}`}
          aria-label="Materi kelas"
        >
          <div className={styles.sidebarHeader}>
            <h2>Materi kelas</h2>
            <button
              className={styles.sidebarClose}
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup materi kelas"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className={styles.moduleProgress}>
            <div className={styles.moduleProgressLabel}>
              <span>Progres modul</span>
              <span>{moduleProgress.completed}/{moduleProgress.total} selesai</span>
            </div>
            <div className={styles.progressBar}>
              <div
                className={styles.progressFill}
                style={{ width: `${(moduleProgress.completed / moduleProgress.total) * 100}%` }}
              />
            </div>
          </div>
          <nav className={styles.curriculumNav}>
            <ul>
              {course.modules.map((mod, modIdx) => (
                <motion.li key={mod.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: modIdx * 0.03 }}>
                  <button
                    className={`${styles.moduleToggle} ${expandedModules.includes(mod.id) ? styles.expanded : ''}`}
                    onClick={() => toggleModuleExpanded(mod.id)}
                    aria-expanded={expandedModules.includes(mod.id)}
                  >
                    <span className={styles.moduleNumber}>{modIdx + 1}</span>
                    <span className={styles.moduleName}>{mod.title}</span>
                    <span className={styles.moduleLessonCount}>{mod.lessons.length} pelajaran</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  {expandedModules.includes(mod.id) && (
                    <ul className={styles.lessonList}>
                      {mod.lessons.map((lesson, lessonIdx) => {
                        const isCurrent = lesson.id === lessonId;
                        const isDone = completedLessons.includes(lesson.id);
                        const isLocked = lessonIsLocked(lesson);
                        
                        return (
                          <motion.li
                            key={lesson.id}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: lessonIdx * 0.02 }}
                          >
                            <button
                              className={`${styles.lessonNavItem} ${isCurrent ? styles.current : ''} ${isDone ? styles.completed : ''} ${isLocked ? styles.locked : ''}`}
                              onClick={() => !isLocked && navigateToLesson(mod.id, lesson.id)}
                              disabled={isLocked}
                              aria-current={isCurrent ? 'true' : 'false'}
                            >
                              <span className={styles.lessonIcon}>
                                {isDone ? (
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                ) : isCurrent ? (
                                  <span className={styles.playIndicator} />
                                ) : lesson.type === 'video' ? (
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <polygon points="23 7 16 12 23 17 23 7" />
                                    <rect x="1" y="5" width="15" height="14" rx="2" />
                                  </svg>
                                ) : lesson.type === 'quiz' ? (
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <circle cx="12" cy="12" r="10" />
                                    <path d="M9 12l2 2 4-4" />
                                  </svg>
                                ) : lesson.type === 'assignment' ? (
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                    <polyline points="14 2 14 8 20 8" />
                                  </svg>
                                ) : (
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                                  </svg>
                                )}
                                {isLocked && (
                                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className={styles.lockIcon}>
                                    <rect x="3" y="11" width="18" height="11" rx="2" />
                                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                  </svg>
                                )}
                              </span>
                              <span className={styles.lessonTitle}>{lesson.title}</span>
                              <span className={styles.lessonDuration}>{lesson.duration}</span>
                            </button>
                          </motion.li>
                        );
                      })}
                    </ul>
                  )}
                </motion.li>
              ))}
            </ul>
          </nav>
          <div className={styles.sidebarFooter}>
            {!['game', 'quiz'].includes(currentLesson.type) && <button className={styles.markCompleteBtn} onClick={() => currentLesson?.id && toggleComplete(currentLesson.id)}>
              {isCompleted ? (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  Tandai belum selesai
                </>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 6v6l4 2" />
                  </svg>
                  Tandai selesai
                </>
              )}
            </button>}
            <div className={styles.navButtons}>
              {prevLesson && (
                <Link
                  href={getLessonHref(prevLesson)}
                  className={styles.navButton}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                  <span>Sebelumnya</span>
                </Link>
              )}
              {nextLesson && !lessonIsLocked(nextLesson) && (
                <Link
                  href={getLessonHref(nextLesson)}
                  className={styles.navButton}
                >
                  <span>Berikutnya</span>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </Link>
              )}
            </div>
          </div>
        </aside>

        {sidebarOpen && (
          <motion.div
            className={styles.backdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        <main className={styles.main}>
          <article className={styles.lessonContent}>
            <header className={styles.lessonHeader}>
              <div className={styles.lessonMeta}>
                <span className={styles.lessonTypeBadge}>{lessonTypeLabel}</span>
                <span className={styles.lessonDurationBadge}>{currentLesson.duration}</span>
              </div>
              <h1 className={styles.lessonTitleMain}>{currentLesson.title}</h1>
              {currentLesson.description && (
                <p className={styles.lessonDescription}>{currentLesson.description}</p>
              )}
            </header>

            {currentLesson.type === 'video' && (
            <div className={styles.videoWrapper}>
              <div className={styles.videoContainer} style={{ '--video-progress': `${videoProgress}%` } as React.CSSProperties}>
                {directVideoUrl ? (
                  <video
                    ref={(el) => {
                      if (el && isPlaying) el.play().catch(() => {});
                    }}
                    className={styles.videoPlayer}
                    onTimeUpdate={handleVideoTimeUpdate}
                    onLoadedMetadata={handleVideoLoadedMetadata}
                    onEnded={handleVideoEnded}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onClick={() => setIsPlaying(prev => !prev)}
                    playsInline
                  >
                    <source src={directVideoUrl} />
                    Your browser does not support the video tag.
                  </video>
                ) : videoEmbedUrl ? (
                  <iframe
                    src={videoEmbedUrl}
                    title={`Video: ${currentLesson.title}`}
                    sandbox="allow-scripts allow-same-origin allow-presentation"
                    allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    style={{ width: '100%', aspectRatio: '16 / 9', border: 0 }}
                  />
                ) : (
                  <div className={styles.videoUnavailable} role="status">
                    <span className={styles.videoUnavailableIcon} aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                    <span>Video belum tersedia</span>
                  </div>
                )}

                {directVideoUrl && (
                  <div className={styles.videoControls}>
                  <div className={styles.progressBarContainer} onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const percent = (e.clientX - rect.left) / rect.width;
                    setVideoProgress(percent * 100);
                  }}>
                    <div className={styles.progressTrack}>
                      <div className={styles.progressBuffer} />
                      <div className={styles.progressPlayed} style={{ width: `${videoProgress}%` }} />
                      <div className={styles.progressHandle} style={{ left: `${videoProgress}%` }} />
                    </div>
                    <div className={styles.timePreview} style={{ left: `${videoProgress}%` }}>
                      {formatTime((videoProgress / 100) * duration)}
                    </div>
                  </div>

                  <div className={styles.controlsRow}>
                    <div className={styles.controlGroup}>
                      <button
                        className={styles.controlButton}
                        onClick={() => setIsPlaying(prev => !prev)}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        aria-pressed={isPlaying}
                      >
                        {isPlaying ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <rect x="6" y="4" width="4" height="16" />
                            <rect x="14" y="4" width="4" height="16" />
                          </svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <polygon points="5 3 19 12 5 21 5 3" />
                          </svg>
                        )}
                      </button>
                      <button
                        className={styles.controlButton}
                        onClick={() => setCurrentTime(0)}
                        aria-label="Restart"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                          <path d="M3 3v5h5" />
                        </svg>
                      </button>
                      <button
                        className={styles.controlButton}
                        onClick={() => setCurrentTime(Math.max(0, currentTime - 10))}
                        aria-label="Rewind 10 seconds"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <polygon points="11 19 2 12 11 5 11 19" />
                          <polygon points="22 19 13 12 22 5 22 19" />
                        </svg>
                        <span className={styles.skipLabel}>10s</span>
                      </button>
                      <button
                        className={styles.controlButton}
                        onClick={() => setCurrentTime(Math.min(duration, currentTime + 10))}
                        aria-label="Forward 10 seconds"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                          <polygon points="13 19 22 12 13 5 13 19" />
                          <polygon points="2 19 11 12 2 5 2 19" />
                        </svg>
                        <span className={styles.skipLabel}>10s</span>
                      </button>
                    </div>

                    <div className={styles.timeDisplay}>
                      <span>{formatTime(currentTime)}</span>
                      <span className={styles.timeSeparator}>/</span>
                      <span>{formatTime(duration)}</span>
                    </div>

                    <div className={styles.controlGroup}>
                      <div className={styles.volumeControl}>
                        <button
                          className={styles.controlButton}
                          onClick={() => setIsMuted(prev => !prev)}
                          aria-label={isMuted ? 'Unmute' : 'Mute'}
                          aria-pressed={isMuted}
                        >
                          {isMuted || volume === 0 ? (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <line x1="23" y1="9" x2="17" y2="15" />
                              <line x1="17" y1="9" x2="23" y2="15" />
                            </svg>
                          ) : volume < 0.5 ? (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                            </svg>
                          ) : (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                            </svg>
                          )}
                        </button>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.1"
                          value={isMuted ? 0 : volume}
                          onChange={(e) => setVolume(Number(e.target.value))}
                          className={styles.volumeSlider}
                          aria-label="Volume"
                        />
                      </div>

                      <div className={styles.settingsControl}>
                        <button
                          className={styles.controlButton}
                          onClick={() => setShowSettings(!showSettings)}
                          aria-label="Settings"
                          aria-expanded={showSettings}
                        >
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <circle cx="12" cy="12" r="3" />
                            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                          </svg>
                        </button>
                        {showSettings && (
                          <motion.div
                            className={styles.settingsPanel}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                          >
                            <div className={styles.settingItem}>
                              <label>Playback Speed</label>
                              <select
                                value={playbackRate}
                                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                                className={styles.settingSelect}
                              >
                                {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(rate => (
                                  <option key={rate} value={rate}>{rate}x</option>
                                ))}
                              </select>
                            </div>
                            <div className={styles.settingItem}>
                              <label>Quality</label>
                              <select className={styles.settingSelect} defaultValue="1080p">
                                <option value="1080p">1080p</option>
                                <option value="720p">720p</option>
                                <option value="480p">480p</option>
                                <option value="360p">360p</option>
                                <option value="auto">Auto</option>
                              </select>
                            </div>
                          </motion.div>
                        )}
                      </div>

                      <button
                        className={styles.controlButton}
                        onClick={() => setFullscreen(prev => !prev)}
                        aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                      >
                        {fullscreen ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                          </svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                  </div>
                )}
              </div>
            </div>
            )}

            {currentLesson.type === 'game' && (
              <div className={styles.activityContent} style={{ padding: '0' }}>
                <iframe
                  ref={gameFrameRef}
                  srcDoc={gameHtml}
                  sandbox="allow-scripts"
                  title="Game"
                  allowFullScreen
                  className={styles.gameIframe}
                  scrolling="no"
                  style={{ height: `${gameHeight}px`, overflow: 'hidden', border: 0, display: 'block', width: '100%' }}
                />
              </div>
            )}

            {currentLesson.type === 'reading' && currentLesson.body && (
              <div className={styles.activityContent}>
                <div
                  className={styles.articleContent}
                  dangerouslySetInnerHTML={{ __html: marked.parse(currentLesson.body) }}
                />
              </div>
            )}

            {currentLesson.type === 'video' && currentLesson.transcript && (
              <section className={styles.activitySection} aria-labelledby="transcript-title">
                <h2 id="transcript-title">Transkrip</h2>
                <p style={{ whiteSpace: 'pre-wrap' }}>{currentLesson.transcript}</p>
              </section>
            )}

            <div className={styles.lessonActions}>
              {!['game', 'quiz'].includes(currentLesson.type) && <button
                className={styles.actionButton}
                onClick={() => currentLesson?.id && toggleComplete(currentLesson.id)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill={isCompleted ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={isCompleted ? 0 : 2} aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 6v6l4 2" />
                </svg>
                {isCompleted ? 'Sudah selesai' : 'Tandai selesai'}
              </button>}
              {(prevLesson || (nextLesson && !lessonIsLocked(nextLesson))) && (
                <div className={styles.lessonNavigation}>
                  {prevLesson && (
                    <Link href={getLessonHref(prevLesson)} className={styles.navLink}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                      <div>
                        <span className={styles.navLabel}>Sebelumnya</span>
                        <span className={styles.navTitle}>{prevLesson.title}</span>
                      </div>
                    </Link>
                  )}
                  {nextLesson && !lessonIsLocked(nextLesson) && (
                    <Link href={getLessonHref(nextLesson)} className={styles.navLink} style={{ flexDirection: 'row-reverse', textAlign: 'right' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M9 18l6-6-6-6" />
                      </svg>
                      <div>
                        <span className={styles.navLabel}>Berikutnya</span>
                        <span className={styles.navTitle}>{nextLesson.title}</span>
                      </div>
                    </Link>
                  )}
                </div>
              )}
            </div>

            {currentLesson.type !== 'video' && currentLesson.type !== 'reading' && (
              <div className={styles.activityContent}>
                {currentLesson.type === 'file' && currentLesson.fileUrl && (
                  <PptViewer fileUrl={currentLesson.fileUrl} fileName={currentLesson.fileName || 'Presentasi'} />
                )}
{currentLesson.type === 'quiz' && (
                  <section aria-label="Kuis" className={styles.quizSection}>
                    <div className={styles.quizProgress} role="progressbar" aria-valuenow={quizAnswerCount} aria-valuemin={0} aria-valuemax={currentLesson.quizQuestions?.length || 0}>
                      <div className={styles.quizProgressInfo}>
                        <span className={styles.quizProgressLabel}>Pertanyaan</span>
                        <span className={styles.quizProgressCurrent}>{quizAnswerCount}</span>
                        <span className={styles.quizProgressTotal}>/ {currentLesson.quizQuestions?.length || 0}</span>
                      </div>
                      <div className={styles.quizProgressBar}>
                        <div className={styles.quizProgressFill} style={{ width: `${Math.round((quizAnswerCount / (currentLesson.quizQuestions?.length || 1)) * 100)}%` }} />
                      </div>
                    </div>

                    {(currentLesson.quizQuestions ?? []).map((question, questionIndex) => (
                      <fieldset key={question.id || questionIndex} className={styles.quizQuestionCard}>
                        <div className={styles.quizQuestionHeader}>
                          <span className={styles.quizQuestionNumber}>{questionIndex + 1}</span>
                          <span className={styles.quizQuestionType}>
                            {question.type === 'short_answer' ? 'Isian Singkat' : 'Pilihan Ganda'}
                          </span>
                          <legend className={styles.quizQuestionText}>{question.question}</legend>
                        </div>

                        {question.media_type === 'image' && question.media_url && (
                          <div className={styles.quizQuestionMedia}>
                            <img
                              className={styles.quizQuestionImage}
                              src={question.media_url}
                              alt={question.media_alt || `Gambar pertanyaan ${questionIndex + 1}`}
                            />
                            {question.media_alt && <p className={styles.quizQuestionImageCaption}>{question.media_alt}</p>}
                          </div>
                        )}
                        {question.media_type === 'video' && question.media_url && (
                          <div className={styles.quizQuestionVideo}>
                            {question.media_url.includes('youtube.com') || question.media_url.includes('youtu.be') ? (
                              <iframe
                                src={question.media_url.replace('watch?v=', 'embed/').replace('youtu.be/', 'youtube.com/embed/')}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                title="Video pertanyaan"
                              />
                            ) : (
                              <video src={question.media_url} controls />
                            )}
                          </div>
                        )}

                        {question.type === 'short_answer' ? (
                          <div className={styles.quizShortAnswer}>
                            <label className={styles.quizShortAnswerLabel}>Jawaban Anda</label>
                            <input
                              type="text"
                              className={styles.quizShortAnswerInput}
                              placeholder="Ketik jawaban di sini..."
                              onChange={(e) => setQuizAnswers((prev) => ({ ...prev, [questionIndex]: e.target.value }))}
                              value={quizAnswers[questionIndex] || ''}
                            />
                            <p className={styles.quizShortAnswerHint}>
                              Jawaban tidak case-sensitive. Masukkan jawaban yang cocok dengan salah satu jawaban yang diterima.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className={styles.quizOptions}>
                              {question.options.map((option, optionIndex) => (
                                <button
                                  key={`${questionIndex}-${optionIndex}`}
                                  type="button"
                                  className={`${styles.quizOption} ${quizAnswers[questionIndex] === optionIndex ? styles.quizOptionSelected : ''}`}
                                  aria-pressed={quizAnswers[questionIndex] === optionIndex}
                                  onClick={() => setQuizAnswers((previous) => ({ ...previous, [questionIndex]: optionIndex }))}
                                >
                                  <input
                                    type="radio"
                                    className={styles.quizOptionInput}
                                    name={`quiz-${questionIndex}`}
                                    checked={quizAnswers[questionIndex] === optionIndex}
                                    onChange={() => setQuizAnswers((previous) => ({ ...previous, [questionIndex]: optionIndex }))}
                                    aria-label={option}
                                  />
                                  <span className={styles.quizOptionText}>{option}</span>
                                </button>
                              ))}
                            </div>
                            {quizResult && question.explanation && (
                              <p className={styles.quizExplanation}>{question.explanation}</p>
                            )}
                          </>
                        )}
                      </fieldset>
                    ))}
                    {(currentLesson.quizQuestions ?? []).length === 0 && (
                      <div className={styles.quizEmpty}>
                        <svg className={styles.quizEmptyIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                          <path d="M9 11l3 3L22 4" />
                          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />
                        </svg>
                        <p className={styles.quizEmptyTitle}>Belum ada pertanyaan</p>
                        <p className={styles.quizEmptyText}>Kuis ini belum memiliki pertanyaan.</p>
                      </div>
                    )}
                    {(currentLesson.quizQuestions ?? []).length > 0 && (
                      <div className={styles.quizSubmit}>
                        <button
                          type="button"
                          onClick={submitQuiz}
                          disabled={quizSubmitting || (currentLesson.quizQuestions ?? []).some((question, index) => {
                            if (question.type === 'short_answer') {
                              return !quizAnswers[index] || String(quizAnswers[index]).trim() === '';
                            }
                            return quizAnswers[index] === undefined;
                          })}
                          className={styles.quizSubmitBtn}
                        >
                          {quizSubmitting ? 'Memeriksa...' : 'Kirim jawaban'}
                        </button>
                      </div>
                    )}
                    {quizResult && (
                      <div className={`${styles.quizResult} ${quizResult.isPassed ? styles.quizResultPassed : styles.quizResultFailed}`} role="status">
                        <div className={`${styles.quizResultScore} ${quizResult.isPassed ? styles.quizResultScorePassed : styles.quizResultScoreFailed}`}>
                          {quizResult.score}
                        </div>
                        <p className={styles.quizResultLabel}>
                          {quizResult.isPassed ? 'Lulus' : 'Belum Lulus'}
                        </p>
                        <p className={styles.quizResultDetail}>
                          {quizResult.isPassed 
                            ? `Selamat! Anda lulus dengan skor ${quizResult.score}.`
                            : `Belum lulus, nilai minimal ${currentLesson.passingScore ?? 80}. Coba lagi!`}
                        </p>
                      </div>
                    )}
                  </section>
                )}
{currentLesson.content
                  ?.filter((section) => currentLesson.type !== 'reading')
                  .map((section) => (
                    <section className={styles.activitySection} key={section.title}>
                      <h2>{section.title}</h2>
                      {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                      {section.items && (
                        <ul>
                          {section.items.map((item) => <li key={item}>{item}</li>)}
                        </ul>
                      )}
                    </section>
                  ))}
              </div>
            )}
            <LessonDiscussion lessonId={lessonId} />
            <CourseTestimonialForm completionPercent={courseProgress.total ? Math.round((courseProgress.completed / courseProgress.total) * 100) : 0} />
          </article>
        </main>
      </div>
    </div>
  );
}
