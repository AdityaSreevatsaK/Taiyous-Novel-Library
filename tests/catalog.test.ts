import { describe, expect, it } from 'vitest';
import { CHAPTERS_PER_PAGE, resolveChapterNumber, searchChapterCatalog } from '../src/lib/catalog';
import type { ChapterItem } from '../src/types';

const largeBook: ChapterItem[] = Array.from({ length: 1356 }, (_, i) => ({
  label: `Chapter ${i + 1}${i === 51 ? ': The Reckoning' : ''}`,
  href: `chapter_${String(i + 1).padStart(4, '0')}.xhtml`,
  level: 0,
}));

describe('Details page chapter browsing', () => {
  it('supports large novels without cutting off chapters', () => {
    expect(largeBook).toHaveLength(1356);
    expect(CHAPTERS_PER_PAGE).toBe(25);
    expect(Math.ceil(largeBook.length / CHAPTERS_PER_PAGE)).toBe(55);
    expect(resolveChapterNumber(largeBook, '1356')?.href).toBe('chapter_1356.xhtml');
    expect(resolveChapterNumber(largeBook, '1')?.label).toBe('Chapter 1');
  });
  it('paginates every chapter in groups of 25, including the final partial page', () => {
    const chapters = searchChapterCatalog(largeBook, '');
    const pages = Array.from({ length: Math.ceil(chapters.length / CHAPTERS_PER_PAGE) },
      (_, page) => chapters.slice(page * CHAPTERS_PER_PAGE, (page + 1) * CHAPTERS_PER_PAGE));
    expect(pages[0].map(c => c.number)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(pages[1][0].number).toBe(26);
    expect(pages.at(-1)?.map(c => c.number)).toEqual([1351, 1352, 1353, 1354, 1355, 1356]);
    expect(pages.every(page => page.length <= 25)).toBe(true);
    expect(pages.flat()).toEqual(chapters);
    expect(Math.floor((25 - 1) / CHAPTERS_PER_PAGE)).toBe(0);
    expect(Math.floor((26 - 1) / CHAPTERS_PER_PAGE)).toBe(1);
    expect(Math.floor((1356 - 1) / CHAPTERS_PER_PAGE)).toBe(54);
  });
  it('finds title matches and supports an exact chapter number', () => {
    expect(searchChapterCatalog(largeBook, 'reckoning').map(c => c.number)).toEqual([52]);
    expect(searchChapterCatalog(largeBook, '1356').some(c => c.number === 1356)).toBe(true);
    expect(searchChapterCatalog(largeBook, 'Chapter 52').some(c => c.number === 52)).toBe(true);
  });
  it('rejects invalid chapter requests', () => {
    for (const value of ['0', '-1', '1357', '1.2', 'xyz', '']) {
      expect(resolveChapterNumber(largeBook, value)).toBeNull();
    }
  });
});
