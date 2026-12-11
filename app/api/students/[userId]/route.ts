import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { hashPassword } from '@/lib/auth';


export async function PUT(req: any, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  return withAuth(async (_innerReq, sessionUser) => {
    const body = await req.json();
    const { account_status, password, email } = body;

    const users = await getUsersCollection();
    const user = await users.findOne({ userId });
    if (!user) return json({ error: 'Siswa tidak ditemukan' }, 404);

    const update: Record<string, unknown> = {};
    if (account_status !== undefined) {
      if (!['active', 'suspended', 'banned'].includes(account_status)) return json({ error: 'Status akun tidak valid' }, 400);
      update.account_status = account_status;
    }
    if (password !== undefined) {
      if (typeof password !== 'string' || password.length < 10 || password.length > 200) return json({ error: 'Password baru harus 10-200 karakter' }, 400);
      update.password_hash = await hashPassword(password);
    }
    if (email !== undefined) {
      const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return json({ error: 'Email tidak valid' }, 400);
      const duplicate = await users.findOne({ email: normalizedEmail, userId: { $ne: userId } });
      if (duplicate) return json({ error: 'Email sudah digunakan' }, 409);
      update.email = normalizedEmail;
    }
    if (!Object.keys(update).length) return json({ error: 'Tidak ada perubahan untuk disimpan' }, 400);

    await users.updateOne({ userId }, { $set: update });

    const __c = await getAuditLogsCollection();
await __c.insertOne({
      admin_id: sessionUser.userId,
      action: 'UPDATE_STUDENT',
      target: userId,
      timestamp: new Date().toISOString(),
      details: `Admin ${sessionUser.name} mengubah akun siswa ${user.name}`,
    });

    return json({ ok: true });
  }, ['super_admin', 'support_community_admin'])(req);
}

