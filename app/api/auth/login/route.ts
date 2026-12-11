import { NextRequest, NextResponse } from 'next/server';
import { findUserByEmail, hashPassword, signToken, setAuthCookieHeader, verifyPassword } from '@/lib/auth';
import { json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';


export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    const normalizedEmail = String(email ?? '').trim().toLowerCase();
    const submittedPassword = String(password ?? '');
    if (!normalizedEmail || !submittedPassword) {
      return json({ error: 'Email dan password diperlukan' }, 400);
    }

    const users = await getUsersCollection();
    const bootstrapEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
    const bootstrapPassword = process.env.INITIAL_ADMIN_PASSWORD;
    const hasSuperAdmin = await users.findOne({ role: 'super_admin' });
    if (!hasSuperAdmin && bootstrapEmail && bootstrapPassword) {
      if (bootstrapPassword.length < 12) {
        return json({ error: 'Password bootstrap admin harus terdiri dari minimal 12 karakter' }, 500);
      }
      await users.insertOne({
        userId: 'admin_1',
        email: bootstrapEmail,
        password_hash: await hashPassword(bootstrapPassword),
        name: 'Super Admin',
        role: 'super_admin',
        account_status: 'active',
        joined_at: new Date().toISOString(),
        last_active_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });
    }

    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      return json({ error: 'Email atau password salah' }, 401);
    }

    const passwordHash = String(user.password_hash || user.password || '');
    const ok = await verifyPassword(submittedPassword, passwordHash);
    if (!ok) {
      return json({ error: 'Email atau password salah' }, 401);
    }

    if (user.account_status === 'suspended' || user.account_status === 'banned') {
      return json({ error: 'Akun telah diblokir. Hubungi admin.' }, 403);
    }

    if (!passwordHash.startsWith('scrypt$')) {
      await users.updateOne(
        { _id: user._id },
        { $set: { password_hash: await hashPassword(submittedPassword) }, $unset: { password: '' } }
      );
    }

    const allowedRoles = ['super_admin', 'curriculum_ai_admin', 'support_community_admin', 'student'];
    if (!allowedRoles.includes(user.role)) {
      return json({ error: 'Akun tidak memiliki peran yang valid' }, 403);
    }

    const token = signToken({
      userId: String(user.userId || user._id),
      email: user.email,
      name: user.name,
      role: user.role,
    });

    try {
      const auditLogs = await getAuditLogsCollection();
      await auditLogs.insertOne({
        admin_id: String(user.userId || user._id),
        action: 'LOGIN',
        target: 'auth',
        timestamp: new Date().toISOString(),
        details: `Admin ${user.name} masuk ke dashboard`,
      });
    } catch (error) {
      console.error('[api/auth/login] Audit log write failed', error);
    }

    return NextResponse.json({
      user: {
        userId: String(user.userId || user._id),
        email: user.email,
        name: user.name,
        role: user.role,
      },
    }, {
      headers: { 'Set-Cookie': setAuthCookieHeader(token) },
    });
  } catch (error) {
    console.error('[api/auth/login] Request failed', error);
    const message = error instanceof Error ? `${error.name} ${error.message}` : '';
    if (/mongo|querysrv|econn|server selection|network|supabase|fetch failed/i.test(message)) {
      return json({ error: 'Layanan login tidak dapat terhubung ke database. Periksa konfigurasi Supabase.' }, 503);
    }
    return json({ error: 'Layanan login mengalami kesalahan konfigurasi.' }, 500);
  }
}

export async function DELETE() {
  return NextResponse.json({ ok: true }, {
    headers: { 'Set-Cookie': 'vtm_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' },
  });
}
