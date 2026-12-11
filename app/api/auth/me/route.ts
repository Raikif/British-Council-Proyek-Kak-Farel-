import { withAuth, json } from '@/lib/api-guard';

export const GET = withAuth(async (_req, user) => {
  return json({ user });
});

