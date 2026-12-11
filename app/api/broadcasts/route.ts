import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getBroadcastsCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { getNotificationsCollection, getUsersCollection } from '@/lib/db';
import { randomUUID } from 'node:crypto';


export const GET = withAuth(async (_req) => {
  const bc = await getBroadcastsCollection();
  const rows = await bc.find().sort({ sent_at: -1 }).toArray();
  return json({ broadcasts: rows.map((r) => ({ id: r._id?.toString() ?? randomUUID(), ...r })) });
}, ['super_admin', 'support_community_admin']);

export const POST = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const { title, message } = body;
  if (!title || !message) return json({ error: 'title dan message diperlukan' }, 400);

  const bc = await getBroadcastsCollection();
  await bc.insertOne({
    _id: randomUUID() as any,
    title,
    message,
    sent_by: sessionUser.userId,
    sent_by_name: sessionUser.name,
    sent_at: new Date().toISOString(),
  });

  const users = await getUsersCollection();
  const notificationCollection = await getNotificationsCollection();
  const students = await users.find({ role: 'student', account_status: 'active' }, { projection: { userId: 1 } }).toArray();
  if (students.length) {
    const sentAt = new Date().toISOString();
    await notificationCollection.insertMany(students.map((student) => ({
      user_id: student.userId,
      title: String(title).slice(0, 160),
      message: String(message).slice(0, 2000),
      sent_at: sentAt,
      is_read: false,
    })));
  }

  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: sessionUser.userId,
    action: 'SEND_BROADCAST',
    target: 'all_students',
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} mengirim pengumuman: ${title}`,
  });

  return json({ ok: true });
}, ['super_admin', 'support_community_admin']);

