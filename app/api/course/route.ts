import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getCoursesCollection } from '@/lib/db';
import { getAuditLogsCollection } from '@/lib/db';

const COURSE_ID = 'course_voicing_the_mute';

export const GET = withAuth(async () => {
  const collection = await getCoursesCollection();
  await collection.updateOne({ _id: COURSE_ID }, {
    $setOnInsert: {
      metadata: {
        title: 'Voicing The Mute',
        subtitle: 'Belajar bahasa isyarat dan komunikasi inklusif',
        description: '',
        status: 'open',
        graduation_rules: { required_completion_percentage: 100, minimum_average_score: 80 },
        seo: { meta_title: 'Voicing The Mute', meta_description: '', keywords: [] },
        updated_at: new Date().toISOString(),
      },
      curriculum: {},
    },
  }, { upsert: true });
  const course = await collection.findOne({ _id: COURSE_ID });
  return json({ course });
});

export const PUT = withAuth(async (req, user) => {
  const collection = await getCoursesCollection();
  const body = await req.json();
  const { metadata } = body;

  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return json({ error: 'metadata diperlukan' }, 400);
  }

  const allowedFields = new Set(['title', 'subtitle', 'description', 'banner_url', 'trailer_video_url', 'status', 'seo', 'graduation_rules']);
  if (Object.keys(metadata).some((key) => !allowedFields.has(key))) {
    return json({ error: 'Field metadata tidak dikenal' }, 400);
  }
  if (metadata.status !== undefined && !['open', 'closed', 'maintenance'].includes(metadata.status)) {
    return json({ error: 'Status kursus tidak valid' }, 400);
  }
  if (metadata.graduation_rules) {
    const rules = metadata.graduation_rules;
    const completion = Number(rules.required_completion_percentage);
    const score = Number(rules.minimum_average_score);
    if (!Number.isFinite(completion) || completion < 0 || completion > 100 || !Number.isFinite(score) || score < 0 || score > 100) {
      return json({ error: 'Aturan kelulusan harus berada pada rentang 0-100' }, 400);
    }
  }

  const update: Record<string, unknown> = {};
  for (const key of Object.keys(metadata)) {
    update[`metadata.${key}`] = (metadata as Record<string, unknown>)[key];
  }
  update['metadata.updated_at'] = new Date().toISOString();

  const result = await collection.updateOne({ _id: COURSE_ID }, { $set: update }, { upsert: true });

  const ac = await getAuditLogsCollection();
  await ac.insertOne({
    admin_id: user.userId,
    action: 'UPDATE_COURSE_METADATA',
    target: COURSE_ID,
    timestamp: new Date().toISOString(),
    details: `Admin ${user.name} mengubah metadata kursus`,
  });

  return json({ ok: true });
}, ['super_admin', 'curriculum_ai_admin']);
