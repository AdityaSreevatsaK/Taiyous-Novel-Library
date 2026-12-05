import { describe, expect, expectTypeOf, it } from 'vitest';
import type { LibraryBook, NovelCatalogueMetadata, NovelCloudAvailability, NovelPersonalNotes, NovelReadingProgress } from './types';

describe('flat LibraryBook compatibility contract', () => {
  it('composes four non-overlapping domains with the existing required fields', () => {
    expectTypeOf<LibraryBook>().toMatchTypeOf<NovelCatalogueMetadata>();
    expectTypeOf<LibraryBook>().toMatchTypeOf<NovelCloudAvailability>();
    expectTypeOf<LibraryBook>().toMatchTypeOf<NovelPersonalNotes>();
    expectTypeOf<LibraryBook>().toMatchTypeOf<NovelReadingProgress>();
    expectTypeOf<Extract<keyof NovelCatalogueMetadata, keyof NovelPersonalNotes | keyof NovelReadingProgress | keyof NovelCloudAvailability>>().toBeNever();
    expectTypeOf<Extract<keyof NovelPersonalNotes, keyof NovelReadingProgress | keyof NovelCloudAvailability>>().toBeNever();
    expectTypeOf<Extract<keyof NovelReadingProgress, keyof NovelCloudAvailability>>().toBeNever();
    const catalogue: NovelCatalogueMetadata = { id: 'a'.repeat(24), title: 'Synthetic novel', author: 'Test author', originalFileName: 'test.epub', importedAt: 1, size: 100 };
    const notes: NovelPersonalNotes = { personalRating: 8, personalTags: ['Test'], pendingReviewSync: true };
    const progress: NovelReadingProgress = { progress: 42, currentChapterNumber: 25, pendingProgressSync: true };
    const book: LibraryBook = { ...catalogue, ...notes, ...progress, cloud: true };
    expect(book).toEqual({ ...catalogue, ...notes, ...progress, cloud: true });
    expect(JSON.parse(JSON.stringify(book))).toEqual(book);
  });
});
