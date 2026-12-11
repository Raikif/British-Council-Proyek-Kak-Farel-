import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { spreadsheetResponse } from '@/lib/spreadsheet';


export const GET = withAuth(async (req) => {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId');
  const lessonId = searchParams.get('lessonId');

  const users = await getUsersCollection();
  const match: Record<string, unknown> = { role: 'student' };
  if (userId) match.userId = userId;

  const rows = await users.find(match).toArray();
  const reports = rows.map((u) => {
    const lp = u.learning_progress ?? {};
    const reportsMap = lp.game_and_quiz_reports ?? {};
    const entries = Object.entries(reportsMap).map(([lid, r]) => {
      const rep = r as any;
      if (lessonId && lid !== lessonId) return null;
      return {
        studentId: u.userId,
        studentName: u.name,
        lessonId: lid,
        ...rep,
      };
    }).filter(Boolean);
    return entries;
  }).flat();

  if (searchParams.get('export') === 'xlsx') {
    return spreadsheetResponse('vtm-game-reports.xlsx', [
      { header: 'User ID', key: 'studentId' },
      { header: 'Nama siswa', key: 'studentName' },
      { header: 'Materi', key: 'lessonId' },
      { header: 'Lulus', key: 'is_passed' },
      { header: 'Skor tertinggi', key: 'highest_score' },
      { header: 'Skor terakhir', key: 'last_score' },
      { header: 'Percobaan', key: 'total_attempts' },
      { header: 'Feedback', key: 'feedback_log' },
    ], reports as Array<Record<string, unknown>>);
  }

  if (searchParams.get('export') === 'csv') {
    const csvCell = (value: unknown) => {
      let text = String(value ?? '');
      if (/^[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const fields = ['studentId', 'studentName', 'lessonId', 'is_passed', 'highest_score', 'last_score', 'total_attempts', 'feedback_log'];
    const lines = [fields.map(csvCell).join(',')];
    for (const report of reports as any[]) lines.push(fields.map((field) => csvCell(report[field])).join(','));
    return new NextResponse(lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="vtm-game-reports.csv"',
      },
    });
  }

  return json({ reports });
});

