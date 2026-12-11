import { withAuth, json } from '@/lib/api-guard';
import { getAuditLogsCollection, getUsersCollection } from '@/lib/db';
import { getCoursesCollection } from '@/lib/db';
import { getPreviousLessonId, getPublishedLessons } from '@/lib/course-progress';

const COURSE_ID = 'course_voicing_the_mute';

export const GET = withAuth(async (_req, sessionUser) => {
  const users = await getUsersCollection();
  const user = await users.findOne({ userId: sessionUser.userId, role: 'student' });
  if (!user || ['suspended', 'banned'].includes(user.account_status)) return json({ error: 'Akun siswa tidak aktif' }, 403);
  const progress = user.learning_progress ?? {};
  return json({
    completed_lesson_ids: progress.completed_lesson_ids ?? [],
    overall_completion_percent: progress.overall_completion_percent ?? 0,
    average_score: progress.average_score ?? 0,
  });
}, ['student']);

export const PUT = withAuth(async (req, sessionUser) => {
  const { module_id, lesson_id, completed } = await req.json();
  if (typeof module_id !== 'string' || typeof lesson_id !== 'string' || typeof completed !== 'boolean') {
    return json({ error: 'module_id, lesson_id, dan completed diperlukan' }, 400);
  }

  const courses = await getCoursesCollection();
  const course = await courses.findOne({ _id: COURSE_ID });
  const module = course?.curriculum?.[module_id];
  const lesson = module?.lessons?.[lesson_id];
  if (!lesson || module.is_published === false || module.is_deleted === true || lesson.is_published === false || lesson.is_deleted === true) {
    return json({ error: 'Materi tidak ditemukan' }, 404);
  }
  if (['game', 'standard_quiz'].includes(lesson.type)) {
    return json({ error: 'Game dan kuis harus diselesaikan melalui penilaian' }, 400);
  }

  const users = await getUsersCollection();
  const user = await users.findOne({ userId: sessionUser.userId, role: 'student' });
  if (!user || ['suspended', 'banned'].includes(user.account_status)) return json({ error: 'Akun siswa tidak aktif' }, 403);
  const progress = user.learning_progress ?? {};
  const completedLessons: string[] = Array.isArray(progress.completed_lesson_ids) ? [...progress.completed_lesson_ids] : [];

  if (completed && lesson.require_previous) {
    const previousId = getPreviousLessonId(course?.curriculum ?? {}, module_id, lesson_id);
    if (previousId && !completedLessons.includes(previousId)) {
      return json({ error: 'Selesaikan materi sebelumnya terlebih dahulu' }, 409);
    }
  }

  const nextCompleted = completed
    ? [...new Set([...completedLessons, lesson_id])]
    : completedLessons.filter((id) => id !== lesson_id);
  const activeLessons = getPublishedLessons(course?.curriculum ?? {}).map((item) => item.lessonId);
  const completionPercent = activeLessons.length
    ? Math.round((nextCompleted.filter((id) => activeLessons.includes(id)).length / activeLessons.length) * 100)
    : 0;
  const reports = progress.game_and_quiz_reports ?? {};
  const scores = Object.values(reports).map((report: any) => Number(report.last_score)).filter(Number.isFinite);
  const averageScore = scores.length ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length) : 0;
  let isGraduated = Boolean(progress.is_graduated);
  let certificate = progress.certificate;
  const rules = course?.metadata?.graduation_rules ?? {};
  const requiredCompletion = Number(rules.required_completion_percentage ?? 100);
  const minimumAverage = Number(rules.minimum_average_score ?? 80);
  const now = new Date().toISOString();

  if (completionPercent >= requiredCompletion && averageScore >= minimumAverage && !isGraduated) {
    isGraduated = true;
    const certificateId = `VTM-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    certificate = { certificate_id: certificateId, issued_at: now, is_revoked: false };
  }

  await users.updateOne({ userId: sessionUser.userId }, {
    $set: {
      'learning_progress.completed_lesson_ids': nextCompleted,
      'learning_progress.overall_completion_percent': completionPercent,
      'learning_progress.average_score': averageScore,
      'learning_progress.is_graduated': isGraduated,
      'learning_progress.certificate': certificate,
      last_active_at: now,
    },
  });

  if (isGraduated && !progress.is_graduated) {
    const auditLogs = await getAuditLogsCollection();
    await auditLogs.insertOne({
      admin_id: 'system',
      action: 'ISSUE_CERTIFICATE',
      target: sessionUser.userId,
      timestamp: now,
      details: `Sertifikat ${certificate?.certificate_id} diterbitkan untuk ${user.name}`,
    });
  }

  return json({ ok: true, completed_lesson_ids: nextCompleted, overall_completion_percent: completionPercent });
}, ['student']);