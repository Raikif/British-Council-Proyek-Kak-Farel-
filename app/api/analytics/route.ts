import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getCoursesCollection } from '@/lib/db';
import { getTestimonialsCollection } from '@/lib/db';
import { spreadsheetResponse } from '@/lib/spreadsheet';


export const GET = withAuth(async (req) => {
  const { searchParams } = new URL(req.url);
  const export_ = searchParams.get('export');

  const users = await getUsersCollection();
  const students = await users.find({ role: 'student' }).toArray();

  const totalStudents = students.length;
  const activeStudents = students.filter((u) => u.account_status === 'active').length;
  const suspended = students.filter((u) => u.account_status === 'suspended').length;
  const banned = students.filter((u) => u.account_status === 'banned').length;

  let totalGraduated = 0;
  const funnel: Record<string, { completed: number; total: number }> = {};
  const gameStats: Record<string, { scores: number[]; attempts: number[] }> = {};

  const __c = await getCoursesCollection();
  const course = await __c.findOne({ _id: 'course_voicing_the_mute' });
  const curriculum = course?.curriculum ?? {};
  let grandTotalLessons = 0;
  const moduleOrder: string[] = [];

  for (const [moduleId, module] of Object.entries(curriculum)) {
    const m = module as any;
    moduleOrder.push(moduleId);
    if (m.is_deleted === true || m.is_published === false) continue;
    const lessons = m.lessons ?? {};
    for (const [lessonId, lesson] of Object.entries(lessons)) {
      const l = lesson as any;
      if (l.is_deleted === true || l.is_published === false) continue;
      grandTotalLessons++;
      funnel[lessonId] = { completed: 0, total: 0 };
      if (l.type === 'game') {
        gameStats[lessonId] = { scores: [], attempts: [] };
      }
    }
  }

  for (const u of students) {
    const lp = u.learning_progress ?? {};
    const completed = Array.isArray(lp.completed_lesson_ids) ? lp.completed_lesson_ids : [];
    if (lp.is_graduated) totalGraduated++;

    for (const lessonId of completed) {
      if (funnel[lessonId]) funnel[lessonId].completed += 1;
    }
    for (const [lid, f] of Object.entries(funnel)) {
      f.total += 1;
    }

    const reports = lp.game_and_quiz_reports ?? {};
    for (const [lid, rep] of Object.entries(reports)) {
      const r = rep as any;
      if (gameStats[lid]) {
        if (r.last_score > 0) gameStats[lid].scores.push(r.last_score);
        gameStats[lid].attempts.push(r.total_attempts ?? 0);
      }
    }
  }

  const funnelResult = Object.entries(funnel).map(([lessonId, f]) => ({
    lessonId,
    completion_percent: f.total ? Math.round((f.completed / f.total) * 100) : 0,
    completed: f.completed,
    total: f.total,
  }));

  const gameDifficulty = Object.entries(gameStats).map(([lessonId, g]) => ({
    lessonId,
    average_score: g.scores.length ? Math.round(g.scores.reduce((a, b) => a + b, 0) / g.scores.length) : 0,
    average_attempts: g.attempts.length ? Math.round(g.attempts.reduce((a, b) => a + b, 0) / g.attempts.length) : 0,
    total_attempts: g.attempts.length,
  }));

  const now = Date.now();
  const activeDaily = students.filter((user) => {
    const lastActive = new Date(user.last_active_at ?? 0).getTime();
    return Number.isFinite(lastActive) && now - lastActive <= 24 * 60 * 60 * 1000;
  }).length;
  const activeMonthly = students.filter((user) => {
    const lastActive = new Date(user.last_active_at ?? 0).getTime();
    return Number.isFinite(lastActive) && now - lastActive <= 30 * 24 * 60 * 60 * 1000;
  }).length;
  const testimonials = await getTestimonialsCollection();
  const featuredReviews = await testimonials.find({ status: 'featured' }, { projection: { rating: 1 } }).toArray();
  const averageRating = featuredReviews.length
    ? Math.round((featuredReviews.reduce((sum, item) => sum + Number(item.rating ?? 0), 0) / featuredReviews.length) * 10) / 10
    : 0;

  if (export_ === 'xlsx') {
    return spreadsheetResponse('vtm-students.xlsx', [
      { header: 'User ID', key: 'userId' },
      { header: 'Nama', key: 'name' },
      { header: 'Email', key: 'email' },
      { header: 'Status', key: 'account_status' },
      { header: 'Progres (%)', key: 'completion_percent' },
      { header: 'Nilai rata-rata', key: 'average_score' },
      { header: 'Lulus', key: 'is_graduated' },
      { header: 'Sertifikat', key: 'certificate_id' },
    ], students.map((user) => {
      const progress = user.learning_progress ?? {};
      return {
        userId: user.userId,
        name: user.name,
        email: user.email,
        account_status: user.account_status,
        completion_percent: progress.overall_completion_percent ?? 0,
        average_score: progress.average_score ?? 0,
        is_graduated: Boolean(progress.is_graduated),
        certificate_id: progress.certificate?.certificate_id ?? '',
      };
    }));
  }

  if (export_ === 'csv') {
    const headers = ['userId', 'name', 'email', 'account_status', 'completion_percent', 'average_score', 'is_graduated', 'certificate_id'];
    const csvCell = (value: unknown) => {
      let text = String(value ?? '');
      if (/^[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const lines = [headers.map(csvCell).join(',')];
    for (const u of students) {
      const lp = u.learning_progress ?? {};
      const cert = lp.certificate ?? {};
      lines.push([
        u.userId, u.name, u.email, u.account_status ?? '',
        lp.overall_completion_percent ?? 0, lp.average_score ?? 0,
        lp.is_graduated ? 1 : 0, cert.certificate_id ?? ''
      ].map(csvCell).join(','));
    }
    return new NextResponse(lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="vtm-analytics.csv"',
      },
    });
  }

  return json({
    metrics: {
      total_students: totalStudents,
      active_students: activeStudents,
      active_daily: activeDaily,
      active_monthly: activeMonthly,
      suspended: suspended,
      banned: banned,
      total_graduated: totalGraduated,
      average_rating: averageRating,
      total_lessons: grandTotalLessons,
    },
    funnel: funnelResult,
    game_difficulty: gameDifficulty,
  });
});

