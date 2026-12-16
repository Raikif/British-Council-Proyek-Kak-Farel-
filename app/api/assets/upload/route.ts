import { NextResponse } from 'next/server';
import { withAuth, json } from '@/lib/api-guard';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from '@/lib/supabase';

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const DOC_EXTENSIONS = ['.ppt', '.pptx', '.pdf'];
const ALLOWED_EXTENSIONS = [...IMAGE_EXTENSIONS, ...DOC_EXTENSIONS];

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_DOC_SIZE = 50 * 1024 * 1024;

function getExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot).toLowerCase();
}

function getContentType(ext: string): string {
  switch (ext) {
    case '.webp': return 'image/webp';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.png': return 'image/png';
    case '.ppt': return 'application/vnd.ms-powerpoint';
    case '.pptx': return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case '.pdf': return 'application/pdf';
    default: return 'application/octet-stream';
  }
}

export const POST = withAuth(async (req) => {
  const form = await req.formData();
  const files = form.getAll('file').filter((value): value is File => value instanceof File);
  if (!files.length) return json({ error: 'Tidak ada file yang diunggah' }, 400);
  if (files.length > 20) return json({ error: 'Maksimal 20 file per unggahan' }, 400);

  const bucket = getSupabaseAdmin().storage.from('vtm-assets');
  const results = [];

  for (const file of files) {
    const ext = getExtension(file.name);
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return json({ error: `File ${file.name} tidak didukung. Format yang diizinkan: ${IMAGE_EXTENSIONS.join(', ')}, ${DOC_EXTENSIONS.join(', ')}` }, 400);
    }

    const maxSize = IMAGE_EXTENSIONS.includes(ext) ? MAX_IMAGE_SIZE : MAX_DOC_SIZE;
    if (file.size > maxSize) {
      return json({ error: `File ${file.name} melebihi batas ukuran ${Math.round(maxSize / 1024 / 1024)} MB` }, 400);
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `${randomUUID()}${ext}`;

    let processed: Buffer;
    let contentType: string;

    if (IMAGE_EXTENSIONS.includes(ext)) {
      try {
        processed = await sharp(buffer, { limitInputPixels: 40_000_000 }).rotate().webp({ quality: 80 }).toBuffer();
      } catch {
        return json({ error: `File ${file.name} bukan gambar yang valid` }, 422);
      }
      contentType = 'image/webp';
    } else {
      processed = buffer;
      contentType = getContentType(ext);
    }

    const { error } = await bucket.upload(fileName, processed, {
      contentType,
      upsert: false,
      cacheControl: '31536000',
    });
    if (error) return json({ error: `Gagal menyimpan ${file.name} ke Supabase Storage` }, 502);

    results.push({
      name: fileName.replace(/\.[^.]+$/, ''),
      url: `/api/assets/${fileName}`,
      originalName: file.name,
      contentType,
      ext,
    });
  }

  return json({ files: results });
}, ['super_admin', 'curriculum_ai_admin']);
