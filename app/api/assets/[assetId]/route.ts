import { getSupabaseAdmin } from '@/lib/supabase';

export async function GET(_req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (!/^[a-f0-9-]+\.webp$/i.test(assetId)) return new Response('Not found', { status: 404 });

  const { data, error } = await getSupabaseAdmin().storage.from('vtm-assets').download(assetId);
  if (error || !data) return new Response('Not found', { status: 404 });
  const buffer = Buffer.from(await data.arrayBuffer());
  return new Response(buffer, {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (!/^[a-f0-9-]+\.webp$/i.test(assetId)) return new Response('Not found', { status: 404 });

  const { error } = await getSupabaseAdmin().storage.from('vtm-assets').remove([assetId]);
  if (error) return new Response('Failed to delete', { status: 500 });

  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
}