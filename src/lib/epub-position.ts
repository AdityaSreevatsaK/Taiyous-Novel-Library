import type { ChapterItem, LibraryBook } from '../types';

export interface EpubPosition { sha256: string; href?: string }
export interface PreviousEpubPosition { sha256: string; cfi: string }
const HASH = /^[0-9a-f]{64}$/;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export function validEpubPosition(v: unknown): boolean {
  return v === null || v === undefined || (object(v) &&
    typeof v.sha256 === 'string' && HASH.test(v.sha256) &&
    (v.href === undefined || (typeof v.href === 'string' && v.href.length <= 2000)));
}
export function validPreviousEpubPosition(v: unknown): boolean {
  return v === null || v === undefined || (object(v) &&
    typeof v.sha256 === 'string' && HASH.test(v.sha256) &&
    typeof v.cfi === 'string' && v.cfi.startsWith('epubcfi(') && v.cfi.length <= 4000);
}
export async function fingerprintEpub(bytes: ArrayBuffer): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(n => n.toString(16).padStart(2, '0')).join('');
}

type Position = Pick<LibraryBook, 'lastCfi' | 'currentChapter' | 'currentChapterNumber' | 'epubPosition' | 'previousEpubPosition'>;
export interface ResumePlan {
  target?: string;
  fallback?: string;
  notice?: string;
  previous?: PreviousEpubPosition;
}
/** Only use a CFI for a known matching edition, or for unbound legacy progress.
 * For a changed file try a known chapter rather than a foreign CFI. Keep
 * the previous verified edition's CFI, including when opening a deep link. */
export function planEpubResume(book: Position, sha256: string | undefined,
  chapters: readonly ChapterItem[], explicit?: string): ResumePlan {
  const first = chapters[0]?.href;
  const active = validEpubPosition(book.epubPosition) ? book.epubPosition : undefined;
  const prior = validPreviousEpubPosition(book.previousEpubPosition) ? book.previousEpubPosition : undefined;
  const changed = !!active && active.sha256 !== sha256;
  if (!changed && (!prior || prior.sha256 !== sha256 || active)) {
    return { target: explicit || book.lastCfi || first, fallback: first, previous: prior };
  }
  const sameHref = active?.href && chapters.find(chapter => chapter.href === active.href)?.href;
  const matching = book.currentChapter ? chapters.filter(chapter => chapter.label === book.currentChapter) : [];
  const byNumber = book.currentChapterNumber && book.currentChapterNumber > 0
    ? chapters[book.currentChapterNumber - 1]?.href : undefined;
  const fallback = sameHref || (matching.length === 1 ? matching[0].href : undefined) || byNumber || first;
  const previous = changed && active && book.lastCfi && book.lastCfi.startsWith('epubcfi(')
    && book.lastCfi.length <= 4000 ? { sha256: active.sha256, cfi: book.lastCfi } : prior;
  const restored = sha256 && prior?.sha256 === sha256 ? prior.cfi : undefined;
  return {
    target: explicit || restored || fallback, fallback,
    previous,
    notice: explicit ? 'This EPUB edition differs from your saved position. Opened your selected chapter.' :
      restored ? 'This EPUB matches an earlier edition. Restored its saved position.' :
      sha256 ? 'This EPUB edition has changed. Resumed at the safest available chapter; the exact previous position was retained.' :
      'The EPUB fingerprint could not be verified. Opened the safest available chapter.',
  };
}
