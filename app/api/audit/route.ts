import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getAuditLogsCollection } from '@/lib/db';


export const GET = withAuth(async (req) => {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get('limit') ?? '50'), 100);

  const al = await getAuditLogsCollection();
  const rows = await al.find().sort({ timestamp: -1 }).limit(limit).toArray();

  return json({
    audit_logs: rows.map((r) => ({
      id: r._id?.toString(),
      admin_id: r.admin_id,
      action: r.action,
      target: r.target,
      timestamp: r.timestamp,
      details: r.details,
    })),
  });
}, ['super_admin']);

