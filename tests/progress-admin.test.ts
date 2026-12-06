import { describe, expect, it } from 'vitest';
import { resetReadingProgress, undoReadingCompletion } from '../src/lib/progress-admin';
import { isFinished, withUpdatedReadingPosition } from '../src/lib/reading-status';
import type { LibraryBook } from '../src/types';

const book: LibraryBook = {
  id:'abcdefabcdefabcdefabcdef', title:'Abe the Wizard', author:'Writer',
  originalFileName:'novel.epub', importedAt:10, progress:80,
  currentChapter:'Chapter 500', currentChapterIndex:499, currentChapterNumber:500,
  lastCfi:'epubcfi(/6/500)', lastOpenedAt:321, progressUpdatedAt:500,
  size:12345, cloud:true, personalRating:9, personalReview:'Keep these notes',
  personalTags:['Favourite'], sourceTags:['Fantasy'], userDescription:'Keep this summary',
};
describe('Owner reading-progress reset', () => {
  it('clears only the reading position and preserves all book metadata and notes', () => {
    const updated=resetReadingProgress(book,600);
    expect(updated).toMatchObject({ id:book.id, title:book.title, progress:0,
      pendingProgressSync:true, progressUpdatedAt:600, personalRating:9,
      personalReview:'Keep these notes', personalTags:['Favourite'], sourceTags:['Fantasy'] });
    expect(updated.lastCfi).toBeUndefined();
    expect(updated.currentChapterNumber).toBeUndefined();
    expect(updated.currentChapterIndex).toBeUndefined();
    expect(updated.lastOpenedAt).toBeUndefined();
    expect(book.progress).toBe(80);
  });
  it('clears the Finished marker only when explicitly resetting the progress', () => {
    const previouslyFinished = { ...book, progress: 21, completedAt: 430 };
    const updated = resetReadingProgress(previouslyFinished, 600);
    expect(updated.progress).toBe(0);
    expect(updated.completedAt).toBeUndefined();
    expect(previouslyFinished.completedAt).toBe(430);
  });

  it('does not allow stale remote progress to win a same-millisecond reset', () => {
    expect(resetReadingProgress(book,499).progressUpdatedAt).toBe(501);
  });
  it('keeps local-only EPUB identities and avoids unnecessary cloud sync', () => {
    const local=resetReadingProgress({...book,cloud:false},600);
    expect(local.pendingProgressSync).toBe(false);
    expect(local.id).toBe(book.id);
    expect(local.size).toBe(book.size);
  });
});

describe('Undo completion without losing position',()=>{
  it('preserves the exact cursor and overrides legacy 100% inference',()=>{
    const finished={...book,status:'Completed',progress:100,completedAt:430};
    const undone=undoReadingCompletion(finished,499);
    expect(undone).toEqual({...finished,completedAt:0,progressUpdatedAt:501,pendingProgressSync:true});
    expect(isFinished(undone)).toBe(false);
    expect(isFinished(withUpdatedReadingPosition(undone,{progress:100},600))).toBe(false);
    expect(isFinished({...undone,completedAt:601})).toBe(true);
    expect(resetReadingProgress(undone,700).completedAt).toBeUndefined();
  });
});
