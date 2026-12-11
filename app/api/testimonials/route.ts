import { NextRequest } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getTestimonialsCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { randomUUID } from 'node:crypto';

function documentId(id: string) {
  return id;
}

export async function GET(req: NextRequest) {
  const tc = await getTestimonialsCollection();
  if (req.nextUrl.searchParams.get('public') === '1') {
    const rows = await tc.find({ status: 'featured' }).sort({ created_at: -1 }).toArray();
    const testimonials = rows.map((row) => ({ ...row, id: row._id?.toString() ?? randomUUID() }));
    const averageRating = testimonials.length
      ? Math.round((testimonials.reduce((sum, item) => sum + Number((item as any).rating ?? 0), 0) / testimonials.length) * 10) / 10
      : 0;
    return json({ testimonials, average_rating: averageRating, count: testimonials.length });
  }

  return withAuth(async () => {
    const rows = await tc.find().sort({ created_at: -1 }).toArray();
    return json({ testimonials: rows.map((row) => ({ ...row, id: row._id?.toString() ?? randomUUID() })) });
  }, ['super_admin', 'support_community_admin'])(req);
}

export const POST = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const rating = Number(body.rating);
  const review = typeof body.review_text === 'string' ? body.review_text.trim() : '';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || review.length < 10 || review.length > 1200) {
    return json({ error: 'Rating harus 1-5 dan ulasan 10-1200 karakter' }, 400);
  }

  const users = await (await import('@/lib/db')).getUsersCollection();
  const user = await users.findOne({ userId: sessionUser.userId, role: 'student', account_status: 'active' });
  if (!user || Number(user.learning_progress?.overall_completion_percent ?? 0) <= 80) {
    return json({ error: 'Ulasan tersedia setelah progres belajar melewati 80%' }, 403);
  }

  const testimonials = await getTestimonialsCollection();
  if (await testimonials.findOne({ user_id: sessionUser.userId })) return json({ error: 'Ulasan sudah pernah dikirim' }, 409);
  await testimonials.insertOne({
    user_id: sessionUser.userId,
    user_name: user.name,
    rating,
    review_text: review,
    status: 'pending',
    created_at: new Date().toISOString(),
  });
  return json({ ok: true }, 201);
}, ['student']);

export const PUT = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const { id, status } = body;
  if (typeof id !== 'string' || !id || !['featured', 'hidden', 'pending'].includes(status)) return json({ error: 'id atau status tidak valid' }, 400);

  const tc = await getTestimonialsCollection();
  const result = await tc.updateOne({ _id: documentId(id) as any }, { $set: { status } });
  if (!result.matchedCount) return json({ error: 'Testimoni tidak ditemukan' }, 404);

  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: sessionUser.userId,
    action: 'MODERATE_TESTIMONIAL',
    target: id,
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} mengubah status ulasan jadi ${status}`,
  });

  return json({ ok: true });
}, ['super_admin', 'support_community_admin']);

