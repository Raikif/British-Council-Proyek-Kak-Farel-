import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CourseLandingPageClient from '@/components/CourseLandingPageClient';
import { getCourse } from '@/lib/course-data';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  let course;
  try {
    course = await getCourse();
  } catch {
    return { title: 'Voicing The Mute', description: 'Kursus sedang tidak tersedia.' };
  }

  if (!course) {
    return { title: 'Course Not Found' };
  }

  return {
    title: course.seo?.title || `${course.title} | ${course.subtitle}`,
    description: course.seo?.description || course.description,
    keywords: course.seo?.keywords,
    openGraph: {
      title: course.seo?.title || course.title,
      description: course.seo?.description || course.description,
      type: 'website',
    },
  };
}

export default async function Home() {
  let course;
  try {
    course = await getCourse();
  } catch {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeContent: 'center', padding: '2rem', textAlign: 'center' }}>
        <h1>Kursus belum dapat dimuat</h1>
        <p>Periksa koneksi layanan, lalu coba lagi.</p>
      </main>
    );
  }

  if (!course) {
    notFound();
  }

  if (course.status === 'maintenance') {
    return <main style={{ padding: '4rem 1.5rem', textAlign: 'center' }}><h1>Kursus sedang dalam pemeliharaan</h1><p>Silakan kembali beberapa saat lagi.</p></main>;
  }

  return <CourseLandingPageClient course={course} />;
}
