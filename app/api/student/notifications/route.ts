import { withAuth, json } from '@/lib/api-guard';
import { getNotificationsCollection } from '@/lib/db';

export const GET = withAuth(async (_req, sessionUser) => {
  const notifications = await getNotificationsCollection();
  const rows = await notifications.find({ user_id: sessionUser.userId })
    .sort({ sent_at: -1 })
    .limit(50)
    .toArray();
  return json({
    notifications: rows.map((row) => ({
      id: row._id?.toString(),
      title: row.title,
      message: row.message,
      sent_at: row.sent_at,
      is_read: row.is_read === true,
    })),
  });
}, ['student']);

export const PUT = withAuth(async (req, sessionUser) => {
  const { id } = await req.json();
  if (typeof id !== 'string' || !id) return json({ error: 'id tidak valid' }, 400);
  const notifications = await getNotificationsCollection();
  const result = await notifications.updateOne(
    { _id: id, user_id: sessionUser.userId },
    { $set: { is_read: true, read_at: new Date().toISOString() } }
  );
  return result.matchedCount ? json({ ok: true }) : json({ error: 'Notifikasi tidak ditemukan' }, 404);
}, ['student']);
