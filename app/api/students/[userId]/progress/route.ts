import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';


export async function PUT(req: any, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return withAuth(async (_innerReq, sessionUser) => {
    const body = await req.json();
    const { lesson_id, completed } = body;

    if (!lesson_id || completed === undefined) {
      return json({ error: 'lesson_id dan completed diperlukan' }, 400);
    }

    const users = await getUsersCollection();
    const user = await users.findOne({ userId });
    if (!user) return json({ error: 'Siswa tidak ditemukan' }, 404);

    const progress = user.learning_progress ?? {};
    const completedList = Array.isArray(progress.completed_lesson_ids) ? [...progress.completed_lesson_ids] : [];

    if (completed && !completedList.includes(lesson_id)) {
      completedList.push(lesson_id);
    } else if (!completed) {
      const idx = completedList.indexOf(lesson_id);
      if (idx !== -1) completedList.splice(idx, 1);
    }

    await users.updateOne(
      { userId },
      { $set: { 'learning_progress.completed_lesson_ids': completedList, last_active_at: new Date().toISOString() } }
    );

    const __c = await getAuditLogsCollection();
await __c.insertOne({
      admin_id: sessionUser.userId,
      action: 'OVERRIDE_PROGRESS',
      target: `${userId}:${lesson_id}`,
      timestamp: new Date().toISOString(),
      details: `Admin ${sessionUser.name} ${completed ? 'menandai selesai' : 'membuka kembali'} materi ${lesson_id} untuk ${user.name}`,
    });

    return json({ ok: true });
  }, ['super_admin', 'support_community_admin'])(req);
}

