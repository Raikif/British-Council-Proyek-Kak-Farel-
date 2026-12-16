import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getCoursesCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { getUsersCollection } from '@/lib/db';
import { getPreviousLessonId } from '@/lib/course-progress';

const COURSE_ID = 'course_voicing_the_mute';

async function audit(user: any, action: string, target: string, details: string) {
  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: user.userId,
    action,
    target,
    timestamp: new Date().toISOString(),
    details,
  });
}

function lessonTypeFields(type: string, body: any, existing: Record<string, unknown> = {}) {
  const content: Record<string, unknown> = { ...existing };
  switch (type) {
    case 'video':
      if ('video_url' in body) content.video_url = body.video_url || '';
      if ('duration_seconds' in body) content.duration_seconds = Number(body.duration_seconds) || 0;
      if ('transcript' in body) content.transcript = body.transcript || '';
      break;
    case 'article':
      if ('body' in body) content.body = body.body || '';
      break;
    case 'file':
      if ('file_url' in body) content.file_url = body.file_url || '';
      if ('file_size' in body) content.file_size = body.file_size || '';
      if ('file_name' in body) content.file_name = body.file_name || '';
      break;
    case 'standard_quiz':
      if ('questions' in body) content.questions = Array.isArray(body.questions) ? body.questions : [];
      break;
    case 'game':
      if ('passing_score' in body) content.passing_score = Math.min(100, Math.max(0, Number(body.passing_score) || 0));
      if ('assets' in body) content.assets = Array.isArray(body.assets) ? body.assets : [];
      if ('prompt_history' in body) content.prompt_history = Array.isArray(body.prompt_history) ? body.prompt_history : [];
      if ('raw_html_game' in body) content.raw_html_game = body.raw_html_game || '';
      break;
  }
  return content;
}

const LESSON_TYPES = ['video', 'article', 'file', 'standard_quiz', 'game'];

function safeMediaUrl(value: unknown) {
  if (value === undefined || value === null || value === '') return true;
  if (typeof value !== 'string') return false;
  if (value.startsWith('/api/assets/') || value.startsWith('/uploads/')) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function validAssets(assets: unknown) {
  if (!Array.isArray(assets) || assets.length > 50) return false;
  const names = new Set<string>();
  return assets.every((asset) => {
    if (!asset || typeof asset !== 'object' || Array.isArray(asset)) return false;
    const item = asset as Record<string, unknown>;
    if (typeof item.name !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(item.name) || names.has(item.name)) return false;
    if (typeof item.alt !== 'string' || item.alt.trim().length < 3 || item.alt.length > 500) return false;
    if (typeof item.url !== 'string' || !(item.url.startsWith('/api/assets/') || /^https:\/\//.test(item.url))) return false;
    names.add(item.name);
    return true;
  });
}

export async function GET(_req: any, { params }: { params: Promise<{ moduleId: string; lessonId: string }> }) {
  return withAuth(async (_innerReq, user) => {
    const { moduleId, lessonId } = await params;
    const collection = await getCoursesCollection();
    const course = await collection.findOne({ _id: COURSE_ID });
    const module = course?.curriculum?.[moduleId];
    const lesson = module?.lessons?.[lessonId];
    if (!lesson || (user.role === 'student' && (lesson.is_deleted === true || module.is_deleted === true))) {
      return json({ error: 'Materi tidak ditemukan' }, 404);
    }
    if (user.role === 'student') {
      if (module.is_published === false || lesson.is_published === false || lesson.type !== 'game') {
        return json({ error: 'Materi tidak ditemukan' }, 404);
      }
      const users = await getUsersCollection();
      const student = await users.findOne({ userId: user.userId, role: 'student', account_status: { $nin: ['suspended', 'banned'] } });
      if (!student) return json({ error: 'Akun siswa tidak aktif' }, 403);
      if (lesson.require_previous) {
        const previousId = getPreviousLessonId(course?.curriculum ?? {}, moduleId, lessonId);
        const completed = student.learning_progress?.completed_lesson_ids ?? [];
        if (previousId && !completed.includes(previousId)) return json({ error: 'Selesaikan materi sebelumnya terlebih dahulu' }, 409);
      }
      return json({ lesson: {
        id: lesson.id,
        title: lesson.title,
        type: lesson.type,
        content: {
          raw_html_game: lesson.content?.raw_html_game ?? '',
          passing_score: lesson.content?.passing_score ?? 80,
        },
      } });
    }
    return json({ lesson });
  }, ['super_admin', 'curriculum_ai_admin', 'support_community_admin', 'student'])(_req as any);
}

export async function POST(req: any, { params }: { params: Promise<{ moduleId: string; lessonId: string }> }) {
  return withAuth(async (_innerReq, user) => {
    const { moduleId, lessonId } = await params;
    const collection = await getCoursesCollection();
    const body = await req.json();
    const type = body.type || 'article';
    if (!LESSON_TYPES.includes(type) || typeof body.title !== 'string' || body.title.trim().length < 1 || body.title.length > 160) {
      return json({ error: 'Judul atau jenis materi tidak valid' }, 400);
    }
    if (type === 'game' && body.assets !== undefined && !validAssets(body.assets)) {
      return json({ error: 'Aset game harus unik, berisi alt, dan maksimal 50 gambar' }, 400);
    }
    if (type === 'video' && !safeMediaUrl(body.video_url)) return json({ error: 'URL video harus menggunakan HTTPS' }, 400);
    if (type === 'file' && !safeMediaUrl(body.file_url)) return json({ error: 'URL file harus menggunakan HTTPS' }, 400);

    const course = await collection.findOne({ _id: COURSE_ID });
    if (!course || !course.curriculum?.[moduleId]) {
      return json({ error: 'Bab tidak ditemukan' }, 404);
    }

    const curriculum = { ...course.curriculum };
    const module = curriculum[moduleId];
    const id = lessonId === 'new' ? `lesson_${Date.now()}` : lessonId || `lesson_${Date.now()}`;

    if (module.lessons[id]) {
      return json({ error: 'Materi sudah ada' }, 409);
    }

    const order = body.order !== undefined ? Number(body.order) : (Object.keys(module.lessons).length + 1);

    module.lessons[id] = {
      id,
      title: body.title.trim(),
      type,
      order,
      estimated_minutes: Number(body.estimated_minutes) || 0,
      is_published: body.is_published !== false,
      require_previous: body.require_previous === true,
      content: lessonTypeFields(type, body),
    };

    curriculum[moduleId] = module;
    await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });
    await audit(user, 'CREATE_LESSON', id, `Admin ${user.name} menambah materi "${module.lessons[id].title}"`);

    return json({ ok: true, lessonId: id });
  }, ['super_admin', 'curriculum_ai_admin'])(req);
}

export async function PUT(req: any, { params }: { params: Promise<{ moduleId: string; lessonId: string }> }) {
  return withAuth(async (_innerReq, user) => {
    const { moduleId, lessonId } = await params;
    const collection = await getCoursesCollection();
    const body = await req.json();
    if (body.type !== undefined && !LESSON_TYPES.includes(body.type)) return json({ error: 'Jenis materi tidak valid' }, 400);
    if (body.title !== undefined && (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 160)) {
      return json({ error: 'Judul materi tidak valid' }, 400);
    }
    if (body.estimated_minutes !== undefined && (!Number.isFinite(Number(body.estimated_minutes)) || Number(body.estimated_minutes) < 0)) {
      return json({ error: 'Estimasi waktu tidak valid' }, 400);
    }
    if (body.content?.passing_score !== undefined && (!Number.isFinite(Number(body.content.passing_score)) || Number(body.content.passing_score) < 0 || Number(body.content.passing_score) > 100)) {
      return json({ error: 'Passing score harus berada pada rentang 0-100' }, 400);
    }
    if (body.content?.video_url !== undefined && !safeMediaUrl(body.content.video_url)) return json({ error: 'URL video harus menggunakan HTTPS' }, 400);
    if (body.content?.file_url !== undefined && !safeMediaUrl(body.content.file_url)) return json({ error: 'URL file harus menggunakan HTTPS' }, 400);
    if (body.content?.assets !== undefined && !validAssets(body.content.assets)) {
      return json({ error: 'Aset game harus unik, berisi alt, dan maksimal 50 gambar' }, 400);
    }
    if (body.content?.raw_html_game !== undefined && (typeof body.content.raw_html_game !== 'string' || body.content.raw_html_game.length > 2_000_000)) {
      return json({ error: 'Kode game melewati batas 2 MB' }, 413);
    }

    const course = await collection.findOne({ _id: COURSE_ID });
    if (!course || !course.curriculum?.[moduleId]?.lessons?.[lessonId]) {
      return json({ error: 'Materi tidak ditemukan' }, 404);
    }

    const curriculum = JSON.parse(JSON.stringify(course.curriculum));
    const lesson = curriculum[moduleId].lessons[lessonId];

    if (body.title !== undefined) lesson.title = body.title;
    if (body.type !== undefined) lesson.type = body.type;
    if (body.order !== undefined) lesson.order = Number(body.order);
    if (body.estimated_minutes !== undefined) lesson.estimated_minutes = Number(body.estimated_minutes);
    if (body.is_published !== undefined) lesson.is_published = body.is_published;
    if (body.require_previous !== undefined) lesson.require_previous = body.require_previous === true;

    if (body.content) {
      lesson.content = lessonTypeFields(lesson.type, body.content, lesson.content ?? {});
    } else if (body.type && body.type !== lesson.type) {
      lesson.content = lessonTypeFields(body.type, body);
    }

    curriculum[moduleId].lessons[lessonId] = lesson;
    await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });
    await audit(user, 'UPDATE_LESSON', lessonId, `Admin ${user.name} mengubah materi "${lesson.title}"`);

    return json({ ok: true });
  }, ['super_admin', 'curriculum_ai_admin'])(req);
}

export async function DELETE(req: any, { params }: { params: Promise<{ moduleId: string; lessonId: string }> }) {
  return withAuth(async (_innerReq, user) => {
    const { moduleId, lessonId } = await params;
    const collection = await getCoursesCollection();

    const course = await collection.findOne({ _id: COURSE_ID });
    if (!course || !course.curriculum?.[moduleId]?.lessons?.[lessonId]) {
      return json({ error: 'Materi tidak ditemukan' }, 404);
    }

    const curriculum = JSON.parse(JSON.stringify(course.curriculum));
    const lesson = curriculum[moduleId].lessons[lessonId];
    const deletedTitle = lesson.title;
    lesson.is_deleted = true;
    lesson.is_published = false;
    lesson.deleted_at = new Date().toISOString();
    await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });
    await audit(user, 'DELETE_LESSON', lessonId, `Admin ${user.name} menghapus materi "${deletedTitle}"`);

    return json({ ok: true });
  }, ['super_admin', 'curriculum_ai_admin'])(req);
}

