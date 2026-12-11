import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const JWT_EXPIRES_IN = '7d';
const DEV_JWT_SECRET = 'vtm-local-development-secret';

function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET harus diatur pada environment produksi.');
  }
  return DEV_JWT_SECRET;
}

export type UserRole = 'super_admin' | 'curriculum_ai_admin' | 'support_community_admin' | 'student';

export interface SessionUser {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
}

const ROLE_HIERARCHY: Record<UserRole, number> = {
  super_admin: 3,
  curriculum_ai_admin: 2,
  support_community_admin: 1,
  student: 0,
};

export function signToken(payload: { userId: string; email: string; name: string; role: UserRole }) {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
}

export function setAuthCookieHeader(token: string): string {
  return `vtm_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}

export function removeAuthCookieHeader(): string {
  return 'vtm_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('vtm_session')?.value;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as SessionUser & { iat?: number; exp?: number };
    return {
      userId: decoded.userId,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role as UserRole,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const err: any = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  return user;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<SessionUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    const isAdmin = user.role !== 'student';
    const targetRole = allowedRoles[0];
    const message = isAdmin && targetRole === 'student'
      ? 'Keluar dari mode admin terlebih dahulu untuk mengakses halaman ini.'
      : 'Akses ditolak. Anda tidak memiliki izin untuk halaman ini.';
    const err: any = new Error(message);
    err.status = 403;
    err.currentRole = user.role;
    err.requiredRole = targetRole;
    throw err;
  }
  return user;
}

export function canAccess(role: UserRole, minRole: UserRole) {
  return ROLE_HIERARCHY[role] >= ROLE_HIERARCHY[minRole];
}

export async function getCurrentAdminUser(): Promise<SessionUser> {
  return requireRole(['super_admin', 'curriculum_ai_admin', 'support_community_admin']);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  const [algorithm, salt, digest] = hash.split('$');
  if (algorithm !== 'scrypt' || !salt || !digest) {
    return constantTimeStringEqual(plain, hash);
  }

  try {
    const expected = Buffer.from(digest, 'hex');
    const actual = scryptSync(plain, salt, expected.length);
    return expected.length > 0 && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const digest = scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${digest}`;
}

function constantTimeStringEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export async function findUserByEmail(email: string) {
  const { getUsersCollection } = await import('./db');
  const users = await getUsersCollection();
  const escapedEmail = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return users.findOne({ email: { $regex: `^${escapedEmail}$`, $options: 'i' } });
}

export async function findUserById(userId: string) {
  const { getUsersCollection } = await import('./db');
  const __u = await getUsersCollection();
return __u.findOne({ userId });
}

export async function getUsersCollection() {
  const { getUsersCollection } = await import('./db');
  return getUsersCollection();
}
