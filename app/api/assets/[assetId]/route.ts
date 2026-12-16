import { getSupabaseAdmin } from '@/lib/supabase';

const ALLOWED_EXTENSIONS = ['.webp', '.jpg', '.jpeg', '.png', '.ppt', '.pptx', '.pdf'];

function getContentType(ext: string): string {
  switch (ext.toLowerCase()) {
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

export async function GET(_req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const ext = assetId.slice(assetId.lastIndexOf('.'));
  if (!ext || !ALLOWED_EXTENSIONS.includes(ext.toLowerCase())) return new Response('Not found', { status: 404 });

  const { data, error } = await getSupabaseAdmin().storage.from('vtm-assets').download(assetId);
  if (error || !data) return new Response('Not found', { status: 404 });
  const buffer = Buffer.from(await data.arrayBuffer());
  const contentType = getContentType(ext);
  return new Response(buffer, {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const ext = assetId.slice(assetId.lastIndexOf('.'));
  if (!ext || !ALLOWED_EXTENSIONS.includes(ext.toLowerCase())) return new Response('Not found', { status: 404 });

  const { error } = await getSupabaseAdmin().storage.from('vtm-assets').remove([assetId]);
  if (error) return new Response('Failed to delete', { status: 500 });

  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
}
