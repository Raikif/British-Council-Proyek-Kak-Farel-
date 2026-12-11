import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { randomUUID } from 'node:crypto';
import { spreadsheetResponse } from '@/lib/spreadsheet';


export const GET = withAuth(async (req) => {
  const users = await getUsersCollection();
  const rows = await users.find({ role: 'student', 'learning_progress.is_graduated': true }).toArray();
  const certs = rows.map((u) => {
    const lp = u.learning_progress ?? {};
    return {
      certificate_id: lp.certificate?.certificate_id,
      student_id: u.userId,
      student_name: u.name,
      student_email: u.email,
      issued_at: lp.certificate?.issued_at,
      is_revoked: lp.certificate?.is_revoked ?? false,
      average_score: lp.average_score,
      completion_percent: lp.overall_completion_percent,
    };
  });
  if (req.nextUrl.searchParams.get('export') === 'xlsx') {
    return spreadsheetResponse('vtm-certificates.xlsx', [
      { header: 'ID Sertifikat', key: 'certificate_id' },
      { header: 'User ID', key: 'student_id' },
      { header: 'Nama siswa', key: 'student_name' },
      { header: 'Email', key: 'student_email' },
      { header: 'Diterbitkan', key: 'issued_at' },
      { header: 'Dicabut', key: 'is_revoked' },
      { header: 'Nilai rata-rata', key: 'average_score' },
      { header: 'Progres (%)', key: 'completion_percent' },
    ], certs as Array<Record<string, unknown>>);
  }
  if (req.nextUrl.searchParams.get('export') === 'csv') {
    const fields = ['certificate_id', 'student_id', 'student_name', 'student_email', 'issued_at', 'is_revoked', 'average_score', 'completion_percent'];
    const csvCell = (value: unknown) => {
      let text = String(value ?? '');
      if (/^[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const lines = [fields.map(csvCell).join(',')];
    for (const certificate of certs) lines.push(fields.map((field) => csvCell(certificate[field as keyof typeof certificate])).join(','));
    return new NextResponse(lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="vtm-certificates.csv"',
      },
    });
  }
  return json({ certificates: certs });
}, ['super_admin', 'support_community_admin']);

export const POST = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const { userId } = body;
  if (!userId) return json({ error: 'userId diperlukan' }, 400);

  const users = await getUsersCollection();
  const user = await users.findOne({ userId });
  if (!user) return json({ error: 'Siswa tidak ditemukan' }, 404);

  const certId = `VTM-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
  await users.updateOne(
    { userId },
    {
      $set: {
        'learning_progress.is_graduated': true,
        'learning_progress.certificate': {
          certificate_id: certId,
          issued_at: new Date().toISOString(),
          is_revoked: false,
        },
      },
    }
  );

  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: sessionUser.userId,
    action: 'MANUAL_ISSUE_CERTIFICATE',
    target: userId,
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} menerbitkan sertifikat paksa ${certId} untuk ${user.name}`,
  });

  return json({ ok: true, certificate_id: certId });
}, ['super_admin', 'support_community_admin']);

export const PUT = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const { certificate_id, revoke } = body;
  if (!certificate_id) return json({ error: 'certificate_id diperlukan' }, 400);

  const users = await getUsersCollection();
  const user = await users.findOne({ 'learning_progress.certificate.certificate_id': certificate_id });
  if (!user) return json({ error: 'Sertifikat tidak ditemukan' }, 404);

  await users.updateOne(
    { 'learning_progress.certificate.certificate_id': certificate_id },
    { $set: { 'learning_progress.certificate.is_revoked': Boolean(revoke) } }
  );

  const __c = await getAuditLogsCollection();
await __c.insertOne({
    admin_id: sessionUser.userId,
    action: revoke ? 'REVOKE_CERTIFICATE' : 'RESTORE_CERTIFICATE',
    target: certificate_id,
    timestamp: new Date().toISOString(),
    details: `Admin ${sessionUser.name} ${revoke ? 'mencabut' : 'mengembalikan'} sertifikat ${certificate_id}`,
  });

  return json({ ok: true });
}, ['super_admin', 'support_community_admin']);

