import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUser, setAuthCookieHeader, signToken } from '@/lib/auth';
import { getUsersCollection } from '@/lib/db';
import { getCoursesCollection } from '@/lib/db';
import { NextRequest } from 'next/server';

const sessionCreations = new Map<string, number[]>();

export async function POST(req: NextRequest) {
  const existingUser = await getSessionUser();
  if (existingUser) {
    if (existingUser.role === 'student') {
      const courses = await getCoursesCollection();
      const course = await courses.findOne({ _id: 'course_voicing_the_mute' }, { projection: { 'metadata.status': 1 } });
      if (course?.metadata?.status === 'maintenance') return NextResponse.json({ error: 'Kursus sedang dalam pemeliharaan' }, { status: 503 });
    }
    return NextResponse.json({ userId: existingUser.userId });
  }

  const courses = await getCoursesCollection();
  const course = await courses.findOne({ _id: 'course_voicing_the_mute' }, { projection: { 'metadata.status': 1 } });
  if (course?.metadata?.status === 'maintenance') return NextResponse.json({ error: 'Kursus sedang dalam pemeliharaan' }, { status: 503 });
  if (course?.metadata?.status === 'closed') return NextResponse.json({ error: 'Pendaftaran siswa baru sedang ditutup' }, { status: 403 });

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const nowMs = Date.now();
  const recent = (sessionCreations.get(ip) ?? []).filter((timestamp) => nowMs - timestamp < 60 * 60 * 1000);
  if (recent.length >= 30) return NextResponse.json({ error: 'Batas pembuatan sesi tercapai. Coba lagi nanti.' }, { status: 429 });
  recent.push(nowMs);
  sessionCreations.set(ip, recent);

  const userId = `guest_${randomUUID()}`;
  const email = `${userId}@anonymous.vtm.id`;
  const name = 'Peserta';
  const now = new Date().toISOString();
  const users = await getUsersCollection();
  await users.insertOne({
    userId,
    email,
    name,
    role: 'student',
    account_status: 'active',
    joined_at: now,
    last_active_at: now,
    learning_progress: {
      completed_lesson_ids: [],
      overall_completion_percent: 0,
      average_score: 0,
      is_graduated: false,
      game_and_quiz_reports: {},
    },
  });

  const token = signToken({ userId, email, name, role: 'student' });
  return NextResponse.json({ userId }, {
    headers: { 'Set-Cookie': setAuthCookieHeader(token) },
  });
}
