/** Production-only entry UX; the Pages API remains the authentication boundary. */
export const PRODUCTION_LIBRARY_ORIGIN = 'https://taiyous-novel-library.pages.dev';
const ATTEMPT_KEY = 'taiyou.oauth-entry-attempt.v1';

function safeReturnPath(path: string): string {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return '/';
  try {
    const url = new URL(path, PRODUCTION_LIBRARY_ORIGIN);
    if (url.origin !== PRODUCTION_LIBRARY_ORIGIN || url.pathname.startsWith('/api/')) return '/';
    return url.pathname;
  } catch { return '/'; }
}

/** Record one automatic attempt per tab until successful login. Storage failure
 * must not create an automatic redirect loop. Explicit sign-in remains possible. */
export function rememberSignIn(storage: Storage, path: string, automatic: boolean): boolean {
  try {
    const previous = storage.getItem(ATTEMPT_KEY);
    if (automatic && previous !== null) return false;
    const target = safeReturnPath(path);
    storage.setItem(ATTEMPT_KEY, !automatic && target === '/' && previous !== null ? safeReturnPath(previous) : target);
    return true;
  } catch { return !automatic; }
}

export function consumeSignInRoute(storage: Storage): string | null {
  try {
    const path = storage.getItem(ATTEMPT_KEY);
    storage.removeItem(ATTEMPT_KEY);
    return path === null ? null : safeReturnPath(path);
  } catch { return null; }
}
