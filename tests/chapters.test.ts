import { describe, expect, it } from 'vitest';
import {
  adjacentStop, approximateProgress, buildReadingStops, firstRealChapterIndex, flattenToc, locateReadingPosition,
  resolveToc, stopTarget, tocIndexAt, type ReadingPosition,
} from '../src/lib/chapters';

describe('EPUB chapter navigation', () => {
  it('flattens nested table-of-contents entries', () => {
    expect(flattenToc([
      { label: 'Part One', href: 'part.xhtml', subitems: [{ label: ' Chapter 1 ', href: 'file0001.xhtml' }] },
      { label: 'Chapter 2', href: 'file0002.xhtml' },
    ])).toEqual([
      { label: 'Part One', href: 'part.xhtml', level: 0 },
      { label: 'Chapter 1', href: 'file0001.xhtml', level: 1 },
      { label: 'Chapter 2', href: 'file0002.xhtml', level: 0 },
    ]);
  });
  const linear = (...hrefs: string[]) => hrefs.map(href => ({ href, linear: true }));
  const chapterList = (...hrefs: string[]) => hrefs.map((href, index) => ({ label: 'Chapter ' + (index + 1), href, level: 0 }));
  /** Press Next until the end. Anchors are 1,000px apart unless given. */
  function walk(stops: ReturnType<typeof buildReadingStops>, tops: Record<string, number> = {}): string[] {
    const visited: string[] = [];
    let position: ReadingPosition = { spineIndex: 0, stop: -1 };
    for (let step = 0; step < 20; step++) {
      const next = adjacentStop(stops, position, 'next');
      if (next < 0) return visited;
      const target = stopTarget(stops, next, position);
      visited.push(target);
      const scrolled = target.includes('#') ? tops[stops[next].fragment] ?? 0 : 0;
      position = locateReadingPosition(stops, stops[next].spineIndex,
        fragment => (fragment ? tops[fragment] ?? 0 : 0) - scrolled, 600, next);
    }
    throw new Error('Next never reached the end: ' + visited.join(', '));
  }

  it('resolves contents links to the exact spine file, relative to the contents file', () => {
    const spine = linear('Text/one/part.xhtml', 'Text/two/part.xhtml', 'Text/chapter%201.xhtml');
    expect(resolveToc(chapterList('../Text/one/part.xhtml', '../Text/two/part.xhtml#intro', '../Text/chapter 1.xhtml'),
      spine, 'nav/toc.ncx').map(item => item.href))
      .toEqual(['Text/one/part.xhtml', 'Text/two/part.xhtml#intro', 'Text/chapter%201.xhtml']);
    // A bare file name is only trusted when it identifies one file.
    expect(resolveToc(chapterList('chapter%201.xhtml', 'part.xhtml'), spine).map(item => item.href))
      .toEqual(['Text/chapter%201.xhtml', 'part.xhtml']);
  });
  it('reaches every linear file, including parts the contents list leaves out', () => {
    const spine = [...linear('one.xhtml', 'one-b.xhtml'), { href: 'note.xhtml', linear: false }, ...linear('two.xhtml', 'end.xhtml')];
    const stops = buildReadingStops(chapterList('one.xhtml', 'two.xhtml'), spine);
    expect(walk(stops)).toEqual(['one.xhtml', 'one-b.xhtml', 'two.xhtml', 'end.xhtml']);
    expect(tocIndexAt(stops, { spineIndex: 1, stop: 1 })).toBe(0);
    // From a file outside the reading order, both directions return to it.
    expect(adjacentStop(stops, { spineIndex: 2, stop: -1 }, 'next')).toBe(2);
    expect(adjacentStop(stops, { spineIndex: 2, stop: -1 }, 'prev')).toBe(1);
  });
  it('moves through chapters sharing a file, even when they cannot scroll to the top', () => {
    const stops = buildReadingStops(chapterList('all.xhtml#a', 'all.xhtml#a', 'all.xhtml#b', 'all.xhtml#c', 'next.xhtml'),
      linear('all.xhtml', 'next.xhtml'));
    expect(walk(stops, { a: 0, b: 1000, c: 2000 })).toEqual(['all.xhtml#a', 'all.xhtml#b', 'all.xhtml#c', 'next.xhtml']);
    const short = { a: 0, b: 200, c: 400 } as Record<string, number>;
    expect(locateReadingPosition(stops, 0, fragment => short[fragment], 600, 2).stop).toBe(2);
    // Scrolling away from the opened chapter follows the text instead.
    expect(locateReadingPosition(stops, 0, fragment => ({ a: -1500, b: -500, c: 900 })[fragment] ?? 0, 600, 0).stop).toBe(1);
  });
  it('opens a shared file at its top so the previous chapter\'s last page is not skipped', () => {
    const stops = buildReadingStops(chapterList('one.xhtml', 'two.xhtml#start'), linear('one.xhtml', 'two.xhtml'));
    expect(walk(stops, { start: 900 })).toEqual(['one.xhtml', 'two.xhtml', 'two.xhtml#start']);
    expect(tocIndexAt(stops, { spineIndex: 1, stop: -1 })).toBe(0);
  });
  it("skips a title page, not the novel's first chapter", () => {
    const chapters = flattenToc([
      {label: 'Title Page', href: 'title_page.xhtml'},
      {label: 'Chapter 1', href: 'file0001.xhtml'},
      {label: 'Chapter 2', href: 'file0002.xhtml'},
    ]);
    expect(firstRealChapterIndex(chapters, 2)).toBe(1);
    expect(firstRealChapterIndex(chapters)).toBe(1);
  });
  it('bounds approximate progress and tracks within a section', () => {
    expect(approximateProgress(0, 625, 1, 5)).toBe(0);
    expect(approximateProgress(10, 100, 5, 10)).toBe(10.4);
    expect(approximateProgress(900, 100)).toBe(100);
    expect(approximateProgress(3, 0)).toBe(0);
  });
});
