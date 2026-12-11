import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import { getCoursesCollection } from '@/lib/db';
import { getAuditLogsCollection, getSystemConfigCollection } from '@/lib/db';
import { decryptSecret, encryptSecret } from '@/lib/secrets';

const COURSE_ID = 'course_voicing_the_mute';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Rate limiter: max 3 requests per 60 seconds per admin
const rateLimitStore = new Map<string, number[]>();
function rateLimited(userId: string): { limited: boolean; remaining: number } {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const hits = rateLimitStore.get(userId) ?? [];
  const recent = hits.filter((t) => now - t < windowMs);
  rateLimitStore.set(userId, recent);
  if (recent.length >= 3) {
    return { limited: true, remaining: 0 };
  }
  recent.push(now);
  rateLimitStore.set(userId, recent);
  return { limited: false, remaining: 3 - recent.length };
}

function cleanGroqOutput(text: string): string {
  let cleaned = text.trim();
  // Remove markdown fences ```html ... ``` or ``` ... ```
  cleaned = cleaned.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '');
  cleaned = cleaned.replace(/^```/, '').replace(/```$/, '');
  cleaned = cleaned.trim();
  // Ensure starts with <!DOCTYPE html and ends with </html>
  const doctypeIdx = cleaned.indexOf('<!DOCTYPE html');
  const htmlEndIdx = cleaned.lastIndexOf('</html>');
  if (doctypeIdx !== -1 && htmlEndIdx !== -1 && htmlEndIdx > doctypeIdx) {
    cleaned = cleaned.slice(doctypeIdx, htmlEndIdx + '</html>'.length);
  }
  return cleaned;
}

function buildSystemPrompt(assets: any[], passingScore: number): string {
  return `Kamu adalah Senior HTML5 Educational Game Developer untuk kursus bahasa isyarat & komunikasi bernama "Voicing The Mute".
Tugasmu adalah membuat game edukasi interaktif berdasarkan permintaan Admin.

ATURAN TEKNIS WAJIB:
1. Buat game dalam format SINGLE-FILE HTML5 UTUH. Seluruh CSS harus berada di dalam tag <style> dan seluruh Javascript harus di dalam tag <script>.
2. JANGAN gunakan pembungkus markdown seperti \`\`\`html atau penjelasan teks apa pun di luar kode. Kembalikan HANYA teks kode HTML murni yang dimulai dengan <!DOCTYPE html> dan diakhiri dengan </html>.
3. Desain game harus responsif, menarik, ramah pengguna, dan tidak menggunakan library eksternal yang membutuhkan instalasi.

ASET GAMBAR YANG TERSEDIA:
Gunakan HANYA gambar-gambar berikut di dalam game sesuai instruksi Admin (Gunakan 'url' untuk atribut src pada tag img, dan gunakan informasi pada 'alt' untuk membuat soal serta memberikan penjelasan/feedback edukatif di dalam layar game ketika siswa menjawab benar atau salah):
${JSON.stringify(assets, null, 2)}

ATURAN PELAPORAN SKOR KE SISTEM (SANGAT KRUSIAL):
Nilai kelulusan (passing score) untuk game ini adalah: ${passingScore} dari skala 0-100.
Setiap kali permainan berakhir (baik siswa menang, kalah, atau selesai menjawab semua soal), selain menampilkan layar hasil & tombol "Main Lagi" di dalam game, kode Javascript-mu WAJIB mengeksekusi fungsi berikut untuk mengirim laporan ke sistem utama MOOC:

window.parent.postMessage({
  type: 'VTM_GAME_REPORT',
  score: skorAkhirSiswa,
  is_passed: skorAkhirSiswa >= ${passingScore},
  feedback_log: ringkasanDetailPerformaSiswa
}, '*');`;
}

export const POST = withAuth(async (req, user) => {
  const rl = rateLimited(user.userId);
  if (rl.limited) {
    return json({ error: 'Terlalu banyak permintaan. Maksimal 3 generate game per menit. Coba lagi nanti.' }, 429);
  }

  const body = await req.json();
  const { moduleId, lessonId, prompt, currentHtml, revision } = body;

  if (typeof moduleId !== 'string' || typeof lessonId !== 'string' || typeof prompt !== 'string' || !prompt.trim()) {
    return json({ error: 'moduleId, lessonId, dan prompt diperlukan' }, 400);
  }
  if (prompt.length > 5000 || (typeof currentHtml === 'string' && currentHtml.length > 100_000)) {
    return json({ error: 'Prompt atau kode game melewati batas ukuran' }, 413);
  }

  const collection = await getCoursesCollection();
  const course = await collection.findOne({ _id: COURSE_ID });
  if (!course || !course.curriculum?.[moduleId]?.lessons?.[lessonId]) {
    return json({ error: 'Materi game tidak ditemukan' }, 404);
  }

  const lesson = course.curriculum[moduleId].lessons[lessonId];
  if (lesson.type !== 'game') {
    return json({ error: 'Materi ini bukan tipe game' }, 400);
  }

  const sc = await getSystemConfigCollection();
  const config = await sc.findOne({ _id: 'config' as any });
  const groq = config?.groq_settings ?? {};
  const storedKey = typeof groq.api_key_encrypted === 'string' ? groq.api_key_encrypted : '';
  const apiKey = storedKey ? decryptSecret(storedKey) : process.env.GROQ_API;
  const model = groq.active_model || 'llama-3.3-70b-versatile';
  const temperature = typeof groq.temperature === 'number' ? groq.temperature : 0.3;

  if (!apiKey) {
    return json({ error: 'Groq API Key belum diatur. Atur di Pengaturan Sistem.' }, 400);
  }

  const assets = lesson.content?.assets ?? [];
    if (!assets.length || assets.some((asset: any) => typeof asset.name !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(asset.name) || typeof asset.alt !== 'string' || !asset.alt.trim() || typeof asset.url !== 'string' || !(asset.url.startsWith('/api/assets/') || /^https:\/\//.test(asset.url))) || new Set(assets.map((asset: any) => asset.name)).size !== assets.length) {
      return json({ error: 'Simpan aset gambar dengan nama unik dan deskripsi alt sebelum membuat game' }, 400);
    }

    if (storedKey && !storedKey.startsWith('enc:v1:')) {
      await sc.updateOne({ _id: 'config' as any }, { $set: { 'groq_settings.api_key_encrypted': encryptSecret(storedKey) } });
    }
  const passingScore = Number(lesson.content?.passing_score ?? 80);
  const systemPrompt = buildSystemPrompt(assets, passingScore);
  const promptHistory = Array.isArray(lesson.content?.prompt_history) ? lesson.content.prompt_history : [];

  const messages: any[] = [
    { role: 'system', content: systemPrompt },
  ];

  if (revision && currentHtml) {
    messages.push({ role: 'user', content: 'Ini adalah kode HTML game saat ini:\n' + currentHtml });
  }

  for (const h of promptHistory) {
    messages.push({ role: h.role || 'user', content: h.content });
  }

  messages.push({ role: 'user', content: prompt });

  let groqResponse;
  try {
    groqResponse = await fetch(GROQ_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature,
        messages,
        max_tokens: 4096,
      }),
    });
  } catch (err) {
    console.error('[Groq] Network error:', err);
    return json({ error: 'Gagal menghubungi Groq API' }, 502);
  }

  if (!groqResponse.ok) {
    const errorText = await groqResponse.text();
    console.error('[Groq] API error:', groqResponse.status, errorText);
    if (groqResponse.status === 429) {
      return json({ error: 'Kuota Groq API terlampaui (429). Coba lagi dalam beberapa menit.' }, 429);
    }
    return json({ error: 'Groq API error: ' + groqResponse.status + ' - ' + errorText }, 502);
  }

  const data = await groqResponse.json();
  console.log('[Groq] Response:', JSON.stringify(data).slice(0, 500));
  const rawHtml = data.choices?.[0]?.message?.content ?? '';
  const cleanedHtml = cleanGroqOutput(rawHtml);

  if (!cleanedHtml.includes('<!DOCTYPE html') || !cleanedHtml.includes('</html>')) {
    return json({ error: 'Hasil AI bukan HTML5 yang valid. Coba revisi prompt.' }, 422);
  }

  const now = new Date().toISOString();
  const historyEntry = { role: 'user', content: prompt, timestamp: now };

  const curriculum = JSON.parse(JSON.stringify(course.curriculum));
  const targetLesson = curriculum[moduleId].lessons[lessonId];
  targetLesson.content.raw_html_game = cleanedHtml;
  targetLesson.content.passing_score = passingScore;
  if (!Array.isArray(targetLesson.content.prompt_history)) targetLesson.content.prompt_history = [];
  targetLesson.content.prompt_history.push(historyEntry);
  targetLesson.content.prompt_history = targetLesson.content.prompt_history.slice(-50);

  await collection.updateOne({ _id: COURSE_ID }, { $set: { curriculum } });

  const al = await getAuditLogsCollection();
await al.insertOne({
    admin_id: user.userId,
    action: revision ? 'REVISE_GAME' : 'GENERATE_GAME',
    target: lessonId,
    timestamp: now,
    details: `Admin ${user.name} ${revision ? 'merevisi' : 'membuat'} game AI pada materi "${lesson.title}"`,
  });

  return json({
    ok: true,
    html: cleanedHtml,
    passing_score: passingScore,
  });
}, ['super_admin', 'curriculum_ai_admin']);

