import { NextRequest, NextResponse } from 'next/server';
import { requireRole, requireAuth, type UserRole } from './auth';

type RouteHandler = (req: NextRequest, user: Awaited<ReturnType<typeof requireAuth>>) => Promise<NextResponse>;

export function withAuth(handler: RouteHandler, allowedRoles?: UserRole[]) {
  return async (req: NextRequest) => {
    try {
      const adminRoles: UserRole[] = ['super_admin', 'curriculum_ai_admin', 'support_community_admin'];
      const user = await requireRole(allowedRoles ?? adminRoles);
      return handler(req, user);
    } catch (err: any) {
      const status = err.status || 500;
      return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status });
    }
  };
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export async function readBody(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    return req.json();
  }
  const form = await req.formData();
  const obj: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    obj[key] = value;
  }
  return obj;
}
