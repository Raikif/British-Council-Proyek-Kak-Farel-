import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';

const ADMIN_ROLES = ['super_admin', 'curriculum_ai_admin', 'support_community_admin'];

export const GET = withAuth(async (req) => {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') ?? '';
  const filter = searchParams.get('filter') ?? 'all';

  const users = await getUsersCollection();
  const match: Record<string, unknown> = { role: { $nin: ADMIN_ROLES } };
  if (q) {
    match.$or = [
      { name: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } },
      { userId: { $regex: q, $options: 'i' } },
    ];
  }
  if (filter === 'active') match.account_status = 'active';
  if (filter === 'suspended') match.account_status = 'suspended';
  if (filter === 'banned') match.account_status = 'banned';
  if (filter === 'anonymous') match.email = { $in: [null, '', undefined] };

  const rows = await users.find(match).sort({ name: 1 }).toArray();
  const data = rows.map((u) => {
    const lp = u.learning_progress ?? {};
    const isAnonymous = !u.email || u.email === '';
    return {
      userId: u.userId,
      name: u.name || 'Pengguna Anonim',
      email: u.email || '-',
      role: u.role || 'anonymous',
      account_status: u.account_status || 'active',
      isAnonymous,
      joined_at: u.joined_at,
      last_active_at: u.last_active_at,
      completion_percent: lp.overall_completion_percent ?? 0,
      average_score: lp.average_score ?? 0,
      is_graduated: lp.is_graduated ?? false,
      certificate: lp.certificate ?? null,
      completed_lesson_ids: Array.isArray(lp.completed_lesson_ids) ? lp.completed_lesson_ids : [],
    };
  });
  return json({ students: data });
}, ['super_admin', 'support_community_admin']);

export const DELETE = withAuth(async (req, sessionUser) => {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId');
  if (!userId) return json({ error: 'userId diperlukan' }, 400);

  const users = await getUsersCollection();
  const user = await users.findOne({ userId });
  if (!user) return json({ error: 'Siswa tidak ditemukan' }, 404);

  await users.updateOne(
    { userId },
    { $set: { 'learning_progress.completed_lesson_ids': [], 'learning_progress.game_and_quiz_reports': {}, 'learning_progress.overall_completion_percent': 0, 'learning_progress.average_score': 0, 'learning_progress.is_graduated': false, 'learning_progress.certificate': null } }
  );

  const al = await getAuditLogsCollection();
  await al.insertOne({
    admin_id: sessionUser.userId,
    action: 'DELETE_STUDENT_PROGRESS',
    target: userId,
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} menghapus progres belajar ${user.name || userId}`,
  });

  return json({ ok: true });
}, ['super_admin', 'support_community_admin']);
