'use client';

import dynamic from 'next/dynamic';
import type { Course } from '@/lib/course-data';

const LessonPage = dynamic(() => import('@/components/LessonPage').then(mod => mod.default), {
  ssr: false,
  loading: () => (
    <div className="lesson-loading">
      <div className="lesson-skeleton header" />
      <div className="lesson-skeleton video" />
      <div className="lesson-skeleton actions" />
      <div className="lesson-skeleton resources" />
    </div>
  ),
});

interface LessonPageClientProps {
  course: Course;
}

export default function LessonPageClient({ course }: LessonPageClientProps) {
  return <LessonPage course={course} />;
}
