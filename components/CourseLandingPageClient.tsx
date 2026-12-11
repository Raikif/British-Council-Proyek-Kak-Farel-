'use client';

import dynamic from 'next/dynamic';
import type { Course } from '@/lib/course-data';

const CourseLandingPage = dynamic(() => import('@/components/CourseLandingPage').then(mod => mod.default), {
  ssr: false,
  loading: () => (
    <div className="course-loading">
      <div className="course-skeleton hero" />
      <div className="course-skeleton tabs" />
      <div className="course-skeleton curriculum" />
      <div className="course-skeleton curriculum" />
      <div className="course-skeleton curriculum" />
    </div>
  ),
});

interface CourseLandingPageClientProps {
  course: Course;
}

export default function CourseLandingPageClient({ course }: CourseLandingPageClientProps) {
  return <CourseLandingPage course={course} />;
}
