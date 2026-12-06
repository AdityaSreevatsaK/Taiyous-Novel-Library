import type { LibraryBook } from '../types';

/** Reset only the reader position for one immutable novel ID.
 * Preserve EPUB, notes, tags, ratings, imported metadata and collections.
 * Move the revision forward even during rapid consecutive writes, so an
 * older cloud position cannot silently resurrect the previous chapter.
 */
export function resetReadingProgress(book: LibraryBook, now = Date.now()): LibraryBook {
  const updatedAt = Math.max(now, (book.progressUpdatedAt || 0) + 1);
  return {
    ...book,
    progress: 0,
    // Reset also clears any explicit completion override.
    completedAt: undefined,
    currentChapter: undefined,
    currentChapterIndex: undefined,
    currentChapterNumber: undefined,
    lastCfi: undefined,
    epubPosition: undefined, previousEpubPosition: undefined,
    lastOpenedAt: undefined,
    progressUpdatedAt: updatedAt,
    pendingProgressSync: !!book.cloud,
  };
}

/** Zero is an explicit not-finished override; undefined remains legacy automatic detection. */
export function undoReadingCompletion(book: LibraryBook, now = Date.now()): LibraryBook {
  return { ...book, completedAt: 0,
    progressUpdatedAt: Math.max(now, (book.progressUpdatedAt || 0) + 1),
    pendingProgressSync: !!book.cloud };
}
