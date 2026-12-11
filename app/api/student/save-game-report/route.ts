import { withAuth, json } from '@/lib/api-guard';
import { getUsersCollection } from '@/lib/db';
import { getCoursesCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';
import { getPreviousLessonId, getPublishedLessons } from '@/lib/course-progress';

const COURSE_ID = 'course_voicing_the_mute';

export const POST = withAuth(async (req, sessionUser) => {
  const body = await req.json();
  const moduleId = typeof body.module_id === 'string' ? body.module_id : '';
  const lessonId = typeof body.lesson_id === 'string' ? body.lesson_id : '';
  if (!moduleId || !lessonId) return json({ error: 'module_id dan lesson_id diperlukan' }, 400);

  const courses = await getCoursesCollection();
  const course = await courses.findOne({ _id: COURSE_ID });
  const module = course?.curriculum?.[moduleId];
  const lesson = module?.lessons?.[lessonId];
  if (!lesson || module.is_published === false || module.is_deleted === true || lesson.is_published === false || lesson.is_deleted === true || !['game', 'standard_quiz'].includes(lesson.type)) {
    return json({ error: 'Materi tidak ditemukan' }, 404);
  }

  let score: number;
  let feedbackLog: string;
  if (lesson.type === 'standard_quiz') {
    const questions = Array.isArray(lesson.content?.questions) ? lesson.content.questions : [];
    const answers = body.answers;
    if (!questions.length || !Array.isArray(answers) || answers.length !== questions.length || answers.some((answer: unknown) => !Number.isInteger(answer) || Number(answer) < 0)) {
      return json({ error: 'Jawaban kuis tidak lengkap' }, 400);
    }
    const correctCount = questions.reduce((count: number, question: any, index: number) => {
      const expected = question.correct_answer ?? question.answer;
      const selectedIndex = Number(answers[index]);
      const selectedOption = question.options?.[selectedIndex];
      const selectedValue = typeof selectedOption === 'object' ? selectedOption.text ?? selectedOption.label : selectedOption;
      const matches = typeof expected === 'number'
        ? selectedIndex === expected
        : String(expected) === String(selectedValue) || String(expected) === String(selectedIndex);
      return count + Number(matches);
    }, 0);
    score = Math.round((correctCount / questions.length) * 100);
    feedbackLog = `${correctCount} dari ${questions.length} jawaban benar.`;
  } else {
    score = Number(body.score);
    if (!Number.isInteger(score) || score < 0 || score > 100) {
      return json({ error: 'Skor harus berupa bilangan bulat 0-100' }, 400);
    }
    feedbackLog = typeof body.feedback_log === 'string' ? body.feedback_log.slice(0, 2000) : '';
  }

  const rawPassingScore = Number(lesson.content?.passing_score ?? 80);
  const passingScore = Number.isFinite(rawPassingScore) ? Math.min(100, Math.max(0, rawPassingScore)) : 80;
  const passedAttempt = score >= passingScore;
  const users = await getUsersCollection();
  const user = await users.findOne({ userId: sessionUser.userId, role: 'student', account_status: { $nin: ['suspended', 'banned'] } });
  if (!user) return json({ error: 'Akun siswa tidak ditemukan atau tidak aktif' }, 403);

  const progress = user.learning_progress ?? {};
  const completed = Array.isArray(progress.completed_lesson_ids) ? [...progress.completed_lesson_ids] : [];
  if (lesson.require_previous) {
    const previousId = getPreviousLessonId(course?.curriculum ?? {}, moduleId, lessonId);
    if (previousId && !completed.includes(previousId)) return json({ error: 'Selesaikan materi sebelumnya terlebih dahulu' }, 409);
  }
  const reports = { ...(progress.game_and_quiz_reports ?? {}) };
  const attemptHistory = Array.isArray(reports[lessonId]?.attempt_history) ? [...reports[lessonId].attempt_history] : [];
  const now = new Date().toISOString();
  attemptHistory.push({
    attempt_number: attemptHistory.length + 1,
    score,
    is_passed: passedAttempt,
    played_at: now,
    feedback_log: feedbackLog,
  });

  reports[lessonId] = {
    is_passed: Boolean(reports[lessonId]?.is_passed || passedAttempt),
    highest_score: Math.max(score, Number(reports[lessonId]?.highest_score ?? 0)),
    last_score: score,
    total_attempts: attemptHistory.length,
    attempt_history: attemptHistory,
  };

  if (passedAttempt && !completed.includes(lessonId)) completed.push(lessonId);

  const publishedLessons = getPublishedLessons(course?.curriculum ?? {}).map((item) => item.lessonId);
  const completionPercent = publishedLessons.length
    ? Math.round((completed.filter((id) => publishedLessons.includes(id)).length / publishedLessons.length) * 100)
    : 0;
  const reportScores = Object.values(reports).map((report: any) => Number(report.last_score)).filter((value) => Number.isFinite(value));
  const averageScore = reportScores.length ? Math.round(reportScores.reduce((total, value) => total + value, 0) / reportScores.length) : 0;

  let isGraduated = Boolean(progress.is_graduated);
  let certificate = progress.certificate;
  const rules = course?.metadata?.graduation_rules ?? {};
  const requiredCompletion = Number(rules.required_completion_percentage ?? 100);
  const minimumAverage = Number(rules.minimum_average_score ?? 80);
  if (completionPercent >= requiredCompletion && averageScore >= minimumAverage && !isGraduated) {
    isGraduated = true;
    const certId = `VTM-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    certificate = { certificate_id: certId, issued_at: now, is_revoked: false };
    const auditLogs = await getAuditLogsCollection();
    await auditLogs.insertOne({
      admin_id: 'system',
      action: 'ISSUE_CERTIFICATE',
      target: sessionUser.userId,
      timestamp: now,
      details: `Sertifikat ${certId} diterbitkan untuk ${user.name}`,
    });
  }

  await users.updateOne({ userId: sessionUser.userId }, {
    $set: {
      'learning_progress.completed_lesson_ids': completed,
      'learning_progress.game_and_quiz_reports': reports,
      'learning_progress.overall_completion_percent': completionPercent,
      'learning_progress.average_score': averageScore,
      'learning_progress.is_graduated': isGraduated,
      'learning_progress.certificate': certificate,
      last_active_at: now,
    },
  });

  return json({ ok: true, score, is_passed: passedAttempt, completion_percent: completionPercent, average_score: averageScore, is_graduated: isGraduated });
}, ['student']);

