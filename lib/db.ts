import { getDocumentCollection, type SupabaseDocumentCollection } from './document-store';

export { getDocumentCollection } from './document-store';
export type { SupabaseDocumentCollection } from './document-store';

export function getUsersCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('users');
}

export function getAuditLogsCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('audit_logs');
}

export function getSystemConfigCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('system_config');
}

export function getDiscussionsCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('discussions');
}

export function getTestimonialsCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('testimonials');
}

export function getBroadcastsCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('broadcasts');
}

export function getNotificationsCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('notifications');
}

export function getCoursesCollection(): SupabaseDocumentCollection {
  return getDocumentCollection('courses');
}

export function docId(doc: Record<string, unknown>): string {
  return String(doc._id ?? '');
}

export function toPlain(doc: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { ...rest, id: String(_id ?? '') };
}
