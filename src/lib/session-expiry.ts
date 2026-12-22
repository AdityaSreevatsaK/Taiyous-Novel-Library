/** Tracks whether the private API has rejected this page's sign-in. The page
 * stays usable: only the server decides access, and local edits are kept. */
export class SessionExpiredError extends Error {
  constructor() {
    super('Sign-in expired. Sign in again to reach your private library');
    this.name = 'SessionExpiredError';
  }
}

let expired = false;
const listeners = new Set<() => void>();

function update(next: boolean): void {
  if (expired === next) return;
  expired = next;
  for (const listener of [...listeners]) listener();
}

export const markSessionExpired = (): void => update(true);
export const markSessionActive = (): void => update(false);
export const isSessionExpired = (): boolean => expired;

export function subscribeSessionExpiry(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Same-origin private API request. Only a 401 means the sign-in has expired;
 * 403 and every other status are left for the caller to explain. */
export async function privateApiFetch(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (response.status === 401) {
    markSessionExpired();
    throw new SessionExpiredError();
  }
  if (response.ok) markSessionActive();
  return response;
}
