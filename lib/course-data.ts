import { getCoursesCollection } from './db';
import { connection } from 'next/server';

export type QuestionType = 'multiple_choice' | 'short_answer';

export interface LessonContentSection {
  title: string;
  paragraphs?: string[];
  items?: string[];
}

export interface Lesson {
  id: string;
  title: string;
  duration: string;
  type: 'video' | 'reading' | 'quiz' | 'assignment' | 'game' | 'file';
  description?: string;
  content?: LessonContentSection[];
  body?: string; // Raw HTML for article/reading type
  videoUrl?: string;
  transcript?: string;
  fileUrl?: string;
  fileName?: string;
  passingScore?: number;
  requirePrevious?: boolean;
  quizQuestions?: Array<{
    id: string;
    type: 'multiple_choice' | 'short_answer';
    question: string;
    options: string[];
    correct_answer: number;
    explanation?: string;
    media_type?: 'none' | 'image' | 'video';
    media_url?: string;
    media_alt?: string;
  }>;
  completed?: boolean;
  locked?: boolean;
}

export interface Module {
  id: string;
  title: string;
  description: string;
  lessons: Lesson[];
  order: number;
}

export interface Instructor {
  name: string;
  title: string;
  bio: string;
  avatar: string;
  social: {
    twitter?: string;
    linkedin?: string;
    github?: string;
    website?: string;
  };
}

export interface Course {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  longDescription: string;
  thumbnail: string;
  previewVideo?: string;
  level: 'Pemula' | 'Menengah' | 'Mahir' | '';
  duration: string;
  lessonsCount: number;
  studentsCount: number;
  rating: number;
  reviewsCount: number;
  price: number;
  category: string;
  tags: string[];
  whatYoullLearn: string[];
  requirements: string[];
  targetAudience: string[];
  modules: Module[];
  instructor: Instructor;
  lastUpdated: string;
  language: string;
  includes: string[];
  status?: string;
  seo?: { title?: string; description?: string; keywords?: string[] };
}

export interface AdminDashboardData {
  title: string;
  subtitle: string;
  description: string;
  status: string;
  duration: string;
  studentsCount: number;
  rating: number;
  reviewsCount: number;
  modules: Module[];
}

function parseJsonField<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return (value as T) ?? fallback;

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, any>
    : {};
}

function normalizeLesson(id: string, value: unknown): Lesson {
  const lesson = asRecord(value);
  const content = asRecord(lesson.content);
  const sourceType = String(lesson.type ?? 'article');
  const type = sourceType === 'standard_quiz' ? 'quiz' : sourceType === 'article' ? 'reading' : sourceType;
  const body = String(content.body ?? lesson.body ?? '');
  const paragraphs = body.split(/\n{2,}/).map((text) => text.trim()).filter(Boolean);
  const oldSections = Array.isArray(lesson.content) ? lesson.content as LessonContentSection[] : [];
  const durationSeconds = Number(content.duration_seconds ?? 0);
  const estimatedMinutes = Number(lesson.estimated_minutes ?? 0);
  const quizQuestions = Array.isArray(content.questions) ? content.questions.map((item: unknown) => {
    const question = asRecord(item);
    const options = Array.isArray(question.options) ? question.options.map((option: unknown) => {
      if (typeof option === 'string') return option;
      const optionRecord = asRecord(option);
      return String(optionRecord.text ?? optionRecord.label ?? '');
    }) : [];
    return {
      id: String(question.id ?? `q_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`),
      type: (question.type === 'short_answer' ? 'short_answer' : 'multiple_choice') as QuestionType,
      question: String(question.question ?? question.text ?? ''),
      options,
      correct_answer: Number(question.correct_answer ?? question.answer ?? 0),
      explanation: String(question.explanation ?? ''),
      media_type: (question.media_type === 'image' || question.media_type === 'video' ? question.media_type : 'none'),
      media_url: String(question.media_url ?? ''),
      media_alt: String(question.media_alt ?? ''),
    };
  }) : undefined;

  const isReading = type === 'reading';

  return {
    id,
    title: String(lesson.title ?? 'Materi'),
    duration: String(lesson.duration ?? (estimatedMinutes ? `${estimatedMinutes} menit` : durationSeconds ? `${Math.ceil(durationSeconds / 60)} menit` : '')),
    type: (['video', 'reading', 'quiz', 'assignment', 'game', 'file'].includes(type) ? type : 'reading') as Lesson['type'],
    description: String(lesson.description ?? ''),
    content: oldSections.length ? oldSections : paragraphs.length ? [{ title: 'Materi', paragraphs }] : [],
    body: isReading && body ? body : undefined,
    videoUrl: String(content.video_url ?? lesson.videoUrl ?? '') || undefined,
    transcript: String(content.transcript ?? '') || undefined,
    fileUrl: String(content.file_url ?? '') || undefined,
    fileName: String(content.file_name ?? '') || undefined,
    passingScore: Number.isFinite(Number(content.passing_score)) ? Number(content.passing_score) : undefined,
    requirePrevious: lesson.require_previous === true,
    quizQuestions,
  };
}

function normalizeModules(value: unknown, publicOnly: boolean): Module[] {
  const raw = parseJsonField<unknown>(value, []);
  const rawModules: [string, unknown][] = Array.isArray(raw)
    ? raw.map((item, index) => [String(asRecord(item).id ?? `module_${index + 1}`), item])
    : Object.entries(asRecord(raw));

  return rawModules
    .map(([id, value]) => {
      const module = asRecord(value);
      const rawLessons: [string, unknown][] = Array.isArray(module.lessons)
        ? module.lessons.map((item: unknown, index: number) => [String(asRecord(item).id ?? `lesson_${index + 1}`), item])
        : Object.entries(asRecord(module.lessons));
      const lessons = rawLessons
        .filter(([, lesson]) => !publicOnly || (asRecord(lesson).is_published !== false && asRecord(lesson).is_deleted !== true))
        .sort((left, right) => Number(asRecord(left[1]).order ?? 0) - Number(asRecord(right[1]).order ?? 0))
        .map(([lessonId, lesson]) => normalizeLesson(lessonId, lesson));

      return {
        id,
        title: String(module.title ?? `Bab ${module.order ?? ''}`),
        description: String(module.description ?? ''),
        lessons,
        order: Number(module.order ?? 0),
        published: module.is_published !== false && module.is_deleted !== true,
      };
    })
    .filter((module) => !publicOnly || module.published)
    .sort((left, right) => left.order - right.order)
    .map(({ published: _published, ...module }) => module);
}

async function getCourseRecord() {
  await connection();
  const collection = await getCoursesCollection();
  return await collection.findOne({ _id: 'course_voicing_the_mute' })
    ?? await collection.findOne({ modules: { $exists: true, $nin: [null, '', '[]'] } }, { sort: { createdAt: 1, _id: 1 } });
}

const COURSE_METADATA: Omit<Course, 'modules' | 'lessonsCount'> = {
  id: 'voicing-the-mute',
  title: 'Voicing the Mute',
  subtitle: '',
  description: '',
  longDescription: '',
  thumbnail: '/ilustrasiHeroSection.webp',
  level: '',
  duration: '',
  studentsCount: 0,
  rating: 0,
  reviewsCount: 0,
  price: 0,
  category: '',
  tags: [],
  whatYoullLearn: [],
  requirements: [],
  targetAudience: [],
  instructor: {
    name: '',
    title: '',
    bio: '',
    avatar: '',
    social: {},
  },
  lastUpdated: '',
  language: '',
  includes: [],
};

export async function getCourse(): Promise<Course> {
  const record = await getCourseRecord();
  const metadata = asRecord(record?.metadata);
  const modules = normalizeModules(record?.curriculum ?? record?.modules, true);

  return {
    ...COURSE_METADATA,
    title: String(metadata.title ?? record?.title ?? COURSE_METADATA.title),
    subtitle: String(metadata.subtitle ?? record?.subtitle ?? COURSE_METADATA.subtitle),
    description: String(metadata.description ?? record?.description ?? COURSE_METADATA.description),
    longDescription: String(metadata.description ?? record?.longDescription ?? COURSE_METADATA.longDescription),
    thumbnail: String(metadata.banner_url ?? record?.thumbnail ?? COURSE_METADATA.thumbnail),
    previewVideo: String(metadata.trailer_video_url ?? record?.previewVideo ?? '') || undefined,
    level: (record?.level ?? COURSE_METADATA.level) as Course['level'],
    duration: String(record?.duration ?? COURSE_METADATA.duration),
    studentsCount: Number(record?.studentsCount ?? record?.students_count ?? 0),
    rating: Number(record?.rating ?? 0),
    reviewsCount: Number(record?.reviewsCount ?? record?.reviews_count ?? 0),
    price: 0,
    category: String(record?.category ?? COURSE_METADATA.category),
    tags: Array.isArray(record?.tags) ? record.tags : COURSE_METADATA.tags,
    whatYoullLearn: Array.isArray(record?.whatYoullLearn) ? record.whatYoullLearn : COURSE_METADATA.whatYoullLearn,
    requirements: Array.isArray(record?.requirements) ? record.requirements : COURSE_METADATA.requirements,
    targetAudience: Array.isArray(record?.targetAudience) ? record.targetAudience : COURSE_METADATA.targetAudience,
    modules,
    lessonsCount: modules.reduce((count, module) => count + module.lessons.length, 0),
    instructor: { ...COURSE_METADATA.instructor, ...asRecord(record?.instructor) },
    lastUpdated: String(metadata.updated_at ?? record?.lastUpdate ?? COURSE_METADATA.lastUpdated),
    language: String(record?.language ?? COURSE_METADATA.language),
    includes: Array.isArray(record?.includes) ? record.includes : COURSE_METADATA.includes,
    status: String(metadata.status ?? record?.status ?? 'open'),
    seo: {
      title: String(metadata.seo?.meta_title ?? ''),
      description: String(metadata.seo?.meta_description ?? ''),
      keywords: Array.isArray(metadata.seo?.keywords) ? metadata.seo.keywords : [],
    },
  };
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  await connection();
  const collection = await getCoursesCollection();
  const record = await collection.findOne({ _id: 'course_voicing_the_mute' })
    ?? await collection.findOne(
    { modules: { $exists: true, $nin: [null, '', '[]'] } },
    {
      projection: {
        title: 1,
        subtitle: 1,
        description: 1,
        status: 1,
        duration: 1,
        studentsCount: 1,
        rating: 1,
        reviewsCount: 1,
        modules: 1,
      },
      sort: { createdAt: 1, _id: 1 },
    }
  );
  const metadata = asRecord(record?.metadata);
  const modules = normalizeModules(record?.curriculum ?? record?.modules, false);

  return {
    title: String(metadata.title ?? record?.title ?? COURSE_METADATA.title),
    subtitle: String(metadata.subtitle ?? record?.subtitle ?? COURSE_METADATA.subtitle),
    description: String(metadata.description ?? record?.description ?? COURSE_METADATA.description),
    status: String(metadata.status ?? record?.status ?? ''),
    duration: String(record?.duration ?? COURSE_METADATA.duration),
    studentsCount: Number(record?.studentsCount ?? 0),
    rating: Number(record?.rating ?? 0),
    reviewsCount: Number(record?.reviewsCount ?? 0),
    modules,
  };
}
