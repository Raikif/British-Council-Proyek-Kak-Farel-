import { NextResponse } from 'next/server';
import { json } from '@/lib/api-guard';

export async function POST() {
  return NextResponse.json({ ok: true }, {
    headers: { 'Set-Cookie': 'vtm_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' },
  });
}
