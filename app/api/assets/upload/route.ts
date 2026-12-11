import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from '@/lib/supabase';

export const POST = withAuth(async (req) => {
  const form = await req.formData();
  const files = form.getAll('file').filter((value): value is File => value instanceof File);
  if (!files.length) return json({ error: 'Tidak ada file yang diunggah' }, 400);
  if (files.length > 20) return json({ error: 'Maksimal 20 gambar per unggahan' }, 400);
  if (files.some((file) => !file.type.startsWith('image/') || file.size > 10 * 1024 * 1024)) {
    return json({ error: 'Unggah gambar dengan ukuran maksimal 10 MB per file' }, 400);
  }

  const bucket = getSupabaseAdmin().storage.from('vtm-assets');

  const results = [];
  for (const file of files) {
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `${randomUUID()}.webp`;

    let processed: Buffer;
    try {
      processed = await sharp(buffer, { limitInputPixels: 40_000_000 }).rotate().webp({ quality: 80 }).toBuffer();
    } catch {
      return json({ error: `File ${file.name} bukan gambar yang valid` }, 422);
    }

    const { error } = await bucket.upload(fileName, processed, {
      contentType: 'image/webp',
      upsert: false,
      cacheControl: '31536000',
    });
    if (error) return json({ error: `Gagal menyimpan ${file.name} ke Supabase Storage` }, 502);
    results.push({
      name: fileName.replace(/\.webp$/, ''),
      url: `/api/assets/${fileName}`,
      originalName: file.name,
    });
  }

  return json({ files: results });
}, ['super_admin', 'curriculum_ai_admin']);

