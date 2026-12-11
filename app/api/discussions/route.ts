import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getDiscussionsCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { getUsersCollection } from '@/lib/db';
import { getCoursesCollection } from '@/lib/db';
import { randomUUID } from 'node:crypto';

function documentId(id: string) {
  return id;
}

export const GET = withAuth(async (req, sessionUser) => {
  const { searchParams } = new URL(req.url);
  const lessonId = searchParams.get('lessonId');
  if (sessionUser.role === 'student') {
    if (!lessonId) return json({ error: 'lessonId diperlukan' }, 400);
    const courses = await getCoursesCollection();
    const course = await courses.findOne({ _id: 'course_voicing_the_mute' });
    const lesson = Object.values(course?.curriculum ?? {}).map((module: any) => module.lessons?.[lessonId]).find(Boolean);
    if (!lesson || lesson.is_published === false || lesson.is_deleted === true) return json({ error: 'Materi tidak ditemukan' }, 404);
  }
  const match: Record<string, unknown> = { is_deleted: { $ne: true } };
  if (lessonId) match.lesson_id = lessonId;

  const dc = await getDiscussionsCollection();
  const rows = await dc.find(match).sort({ is_pinned: -1, created_at: -1 }).toArray();
  return json({
    discussions: rows.map((r) => ({ ...r, id: r._id?.toString() ?? randomUUID() })),
    can_post: sessionUser.role === 'student',
  });
}, ['super_admin', 'support_community_admin', 'student']);

export const POST = withAuth(async (req, sessionUser) => {
  const { lesson_id, question_text } = await req.json();
  const question = typeof question_text === 'string' ? question_text.trim() : '';
  if (typeof lesson_id !== 'string' || question.length < 3 || question.length > 2000) {
    return json({ error: 'Pertanyaan harus berisi 3-2000 karakter dan lesson_id valid' }, 400);
  }

  const courses = await getCoursesCollection();
  const course = await courses.findOne({ _id: 'course_voicing_the_mute' });
  const lesson = Object.values(course?.curriculum ?? {}).map((module: any) => module.lessons?.[lesson_id]).find(Boolean);
  if (!lesson || lesson.is_published === false || lesson.is_deleted === true) return json({ error: 'Materi tidak ditemukan' }, 404);

  const users = await getUsersCollection();
  const student = await users.findOne({ userId: sessionUser.userId, role: 'student', account_status: 'active' });
  if (!student) return json({ error: 'Akun siswa tidak aktif' }, 403);

  const now = new Date().toISOString();
  const discussions = await getDiscussionsCollection();
  await discussions.insertOne({
    _id: randomUUID() as any,
    lesson_id,
    user_id: sessionUser.userId,
    user_name: student.name,
    question_text: question,
    is_pinned: false,
    is_deleted: false,
    created_at: now,
    replies: [],
  });
  return json({ ok: true }, 201);
}, ['student']);

export const PUT = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const { id, is_pinned, action, reply_text } = body;
  if (typeof id !== 'string' || !id) return json({ error: 'id diperlukan' }, 400);

  if (action === 'delete') {
    const dc = await getDiscussionsCollection();
    await dc.updateOne({ _id: documentId(id) as any }, { $set: { is_deleted: true, deleted_at: new Date().toISOString() } });
    const __c = await getAuditLogsCollection();
await __c.insertOne({
      admin_id: sessionUser.userId,
      action: 'DELETE_DISCUSSION',
      target: id,
      timestamp: new Date().toISOString(),
      details: `Admin ${sessionUser.name} menghapus diskusi`,
    });
    return json({ ok: true });
  }

  if (action === 'reply') {
    const reply = typeof reply_text === 'string' ? reply_text.trim() : '';
    if (reply.length < 1 || reply.length > 2000) return json({ error: 'Balasan harus berisi 1-2000 karakter' }, 400);
    const dc = await getDiscussionsCollection();
    const result = await dc.updateOne({ _id: documentId(id) as any, is_deleted: { $ne: true } }, {
      $push: { replies: {
        replier_id: sessionUser.userId,
        replier_name: sessionUser.name,
        is_admin: true,
        reply_text: reply,
        created_at: new Date().toISOString(),
      } } as any,
    });
    if (!result.matchedCount) return json({ error: 'Diskusi tidak ditemukan' }, 404);
    const auditLogs = await getAuditLogsCollection();
    await auditLogs.insertOne({ admin_id: sessionUser.userId, action: 'REPLY_DISCUSSION', target: id, timestamp: new Date().toISOString(), details: `Admin ${sessionUser.name} membalas diskusi` });
    return json({ ok: true });
  }

  const update: Record<string, unknown> = {};
  if (is_pinned !== undefined) update.is_pinned = Boolean(is_pinned);
  const dc = await getDiscussionsCollection();
  await dc.updateOne({ _id: documentId(id) as any, is_deleted: { $ne: true } }, { $set: update });

  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: sessionUser.userId,
    action: 'MODERATE_DISCUSSION',
    target: id,
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} memoderasi diskusi`,
  });

  return json({ ok: true });
}, ['super_admin', 'support_community_admin']);

export const DELETE = withAuth(async (req, sessionUser) => {
  const { searchParams } = new URL(req.url);
  const body = await req.json().catch(() => ({}));
  const id = searchParams.get('id') ?? body.id;
  if (!id) return json({ error: 'id diperlukan' }, 400);
  const dc = await getDiscussionsCollection();
  await dc.updateOne({ _id: documentId(String(id)) as any }, { $set: { is_deleted: true, deleted_at: new Date().toISOString() } });
  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: sessionUser.userId,
    action: 'DELETE_DISCUSSION',
    target: id,
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} menghapus diskusi`,
  });
  return json({ ok: true });
}, ['super_admin', 'support_community_admin']);

