let sessionRequest: Promise<boolean> | null = null;

export function ensureStudentSession() {
  if (!sessionRequest) {
    sessionRequest = fetch('/api/student/session', { method: 'POST', credentials: 'include' })
      .then((response) => response.ok)
      .catch(() => false);
  }
  return sessionRequest;
}
