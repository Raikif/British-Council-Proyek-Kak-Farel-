import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import LessonPageClient from '@/components/LessonPageClient';
import { getCourse } from '@/lib/course-data';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface LessonPageRouteProps {
  params: Promise<{
    moduleId: string;
    lessonId: string;
  }>;
}

export async function generateMetadata({ params }: LessonPageRouteProps): Promise<Metadata> {
  const { moduleId, lessonId } = await params;
  let course;
  try {
    course = await getCourse();
  } catch {
    return { title: 'Materi belum tersedia' };
  }

  if (!course) {
    return { title: 'Lesson Not Found' };
  }

  const module = course.modules.find(item => item.id === moduleId);
  const lesson = module?.lessons.find(item => item.id === lessonId);

  if (!lesson) {
    return { title: 'Lesson Not Found' };
  }

  return {
    title: `${lesson.title} | ${course.title}`,
    description: lesson.description || `Watch ${lesson.title} from ${course.title}`,
    openGraph: {
      title: lesson.title,
      description: lesson.description || `Lesson from ${course.title}`,
      type: 'video.other',
    },
  };
}

export default async function LessonPageRoute({ params }: LessonPageRouteProps) {
  const { moduleId, lessonId } = await params;
  let course;
  try {
    course = await getCourse();
  } catch {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeContent: 'center', padding: '2rem', textAlign: 'center' }}>
        <h1>Materi belum dapat dimuat</h1>
        <p>Periksa koneksi layanan, lalu coba lagi.</p>
      </main>
    );
  }

  if (!course) {
    notFound();
  }
  if (course.status === 'maintenance') notFound();
  if (course.status === 'closed') {
    const user = await getSessionUser();
    if (user?.role !== 'student') notFound();
  }

  const module = course.modules.find(item => item.id === moduleId);
  const lesson = module?.lessons.find(item => item.id === lessonId);

  if (!module || !lesson) {
    notFound();
  }

  return <LessonPageClient course={course} />;
}