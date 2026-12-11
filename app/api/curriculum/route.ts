import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getCoursesCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { randomUUID } from 'node:crypto';

const COURSE_ID = 'course_voicing_the_mute';

async function audit(user: any, action: string, target: string, details: string) {
  const ac = await getAuditLogsCollection();
  await ac.insertOne({
    admin_id: user.userId,
    action,
    target,
    timestamp: new Date().toISOString(),
    details,
  });
}

export const GET = withAuth(async (req) => {
  const collection = await getCoursesCollection();
  const listOnly = req.nextUrl.searchParams.get('list') === '1';
  const projection: Record<string, 0 | 1 | boolean> = {};
  if (listOnly) {
    projection['curriculum'] = 1;
  }
  const course = await collection.findOne({ _id: COURSE_ID }, { projection });
  if (!course) return json({ error: 'Kursus tidak ditemukan' }, 404);

  let curriculum = course.curriculum ?? {};
  if (listOnly) {
    curriculum = stripHeavyFields(curriculum);
  }
  return json({ curriculum });
});

function stripHeavyFields(curriculum: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [moduleId, module] of Object.entries(curriculum)) {
    const m = module as Record<string, unknown>;
    const lessons: Record<string, unknown> = {};
    for (const [lessonId, lesson] of Object.entries(m.lessons ?? {})) {
      const l = lesson as Record<string, unknown>;
      lessons[lessonId] = {
        id: lessonId,
        title: l.title,
        type: l.type,
        order: l.order,
        estimated_minutes: l.estimated_minutes,
        is_published: l.is_published,
        require_previous: l.require_previous,
        is_deleted: l.is_deleted === true,
      };
    }
    out[moduleId] = {
      id: moduleId,
      title: m.title,
      description: m.description,
      order: m.order,
      is_published: m.is_published,
      is_deleted: m.is_deleted === true,
      lessons,
    };
  }
  return out;
}

export const POST = withAuth(async (req, user) => {
  const collection = await getCoursesCollection();
  const body = await req.json();
  const { title, description, order, is_published } = body;

  if (!title) return json({ error: 'Judul bab diperlukan' }, 400);

  const course = await collection.findOne({ _id: COURSE_ID });
  if (!course) return json({ error: 'Kursus tidak ditemukan' }, 404);

  const curriculum = course.curriculum ?? {};
  const moduleId = `module_${Date.now()}`;
  const nextOrder = typeof order === 'number' ? order : Object.keys(curriculum).length + 1;

  curriculum[moduleId] = {
    id: moduleId,
    title,
    description: description || '',
    order: nextOrder,
    is_published: is_published !== false,
    lessons: {},
  };

  await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });
  await audit(user, 'CREATE_MODULE', moduleId, `Admin ${user.name} menambah bab "${title}"`);

  return json({ ok: true, moduleId });
}, ['super_admin', 'curriculum_ai_admin']);

export const PUT = withAuth(async (req, user) => {
  const collection = await getCoursesCollection();
  const body = await req.json();
  const { moduleId, title, description, order, is_published } = body;

  if (!moduleId) return json({ error: 'moduleId diperlukan' }, 400);

  const course = await collection.findOne({ _id: COURSE_ID });
  if (!course || !course.curriculum?.[moduleId]) {
    return json({ error: 'Bab tidak ditemukan' }, 404);
  }

  const curriculum = { ...course.curriculum };
  const module = { ...curriculum[moduleId] };
  if (title !== undefined) module.title = title;
  if (description !== undefined) module.description = description;
  if (order !== undefined) module.order = order;
  if (is_published !== undefined) module.is_published = is_published;
  curriculum[moduleId] = module;

  await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });
  await audit(user, 'UPDATE_MODULE', moduleId, `Admin ${user.name} mengubah bab "${module.title}"`);

  return json({ ok: true });
}, ['super_admin', 'curriculum_ai_admin']);

export const DELETE = withAuth(async (req, user) => {
  const collection = await getCoursesCollection();
  const { searchParams } = new URL(req.url);
  const moduleId = searchParams.get('moduleId');

  if (!moduleId) return json({ error: 'moduleId diperlukan' }, 400);

  const course = await collection.findOne({ _id: COURSE_ID });
  if (!course || !course.curriculum?.[moduleId]) {
    return json({ error: 'Bab tidak ditemukan' }, 404);
  }

  const curriculum = { ...course.curriculum };
  curriculum[moduleId] = {
    ...curriculum[moduleId],
    is_deleted: true,
    is_published: false,
    deleted_at: new Date().toISOString(),
  };

  await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });
  await audit(user, 'DELETE_MODULE', moduleId, `Admin ${user.name} menghapus bab`);

  return json({ ok: true });
}, ['super_admin', 'curriculum_ai_admin']);

