import { parseLibraryRoute } from './routes';

/** The reader keeps /read/chapter-N up to date as you read. Those addresses
 * describe the saved position; they are not a request to open chapter N.
 * History state survives reload and Back, but never a newly opened link, so it
 * tells the two apart. */
const KEY = 'taiyouReaderPosition';

export function readerPositionState(state: unknown): Record<string, unknown> {
  const previous = state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  return { ...previous, [KEY]: true };
}

const writtenByReader = (state: unknown): boolean =>
  !!state && typeof state === 'object' && (state as Record<string, unknown>)[KEY] === true;

/** The chapter a link explicitly asks for, or undefined to resume the saved position. */
export function requestedReaderChapter(path: string, state: unknown): number | undefined {
  const route = parseLibraryRoute(path);
  return route.page === 'reader' && !writtenByReader(state) ? route.chapter : undefined;
}

/** Signing in starts a new page without this history entry, so drop a chapter
 * the reader wrote itself. The remaining /read address resumes where you were. */
export function readerReturnPath(path: string, state: unknown): string {
  const route = parseLibraryRoute(path);
  return route.page === 'reader' && writtenByReader(state) ? path.replace(/\/chapter-\d+\/?$/, '') : path;
}
