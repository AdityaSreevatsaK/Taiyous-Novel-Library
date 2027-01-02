import { describe, expect, it } from 'vitest';
import { readerPositionState, readerReturnPath, requestedReaderChapter } from './reader-history';

describe('reader addresses in browser history', () => {
  const path = '/novels/example/read/chapter-5';
  it('resumes the saved position for an address the reader wrote, and keeps opened chapter links', () => {
    const written = readerPositionState({ other: 1 });
    expect(written.other).toBe(1);
    expect(requestedReaderChapter(path, written)).toBeUndefined();
    expect(requestedReaderChapter(path, null)).toBe(5);
    expect(requestedReaderChapter('/novels/example/read', null)).toBeUndefined();
  });
  it('returns from sign-in to the saved position, or to a chapter link that was opened', () => {
    expect(readerReturnPath(path, readerPositionState(null))).toBe('/novels/example/read');
    expect(readerReturnPath(path, null)).toBe(path);
    expect(readerReturnPath('/finished', readerPositionState(null))).toBe('/finished');
  });
});
