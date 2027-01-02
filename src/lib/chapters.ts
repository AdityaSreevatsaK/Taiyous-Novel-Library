import type { ChapterItem } from '../types';

export interface NavigationNode {
  label?: string;
  href?: string;
  subitems?: NavigationNode[];
}

export function flattenToc(items: NavigationNode[], level = 0): ChapterItem[] {
  return items.flatMap((item) => [
    ...(item.href ? [{ label: (item.label || 'Untitled chapter').trim(), href: item.href, level }] : []),
    ...flattenToc(item.subitems || [], level + 1),
  ]);
}

/** The parts of an EPUB.js spine item that navigation needs. */
export interface SpineItem { href: string; linear: boolean }

/** One place that Previous/Next can open: a contents entry, or a spine file
 * that the contents list leaves out. Several stops can share one file. */
export interface ReadingStop {
  spineIndex: number;
  /** EPUB.js target: the spine file, plus an anchor when the entry has one. */
  href: string;
  fragment: string;
  /** Index in the contents list, or -1 for an unlisted file. */
  tocIndex: number;
}
/** stop is -1 for text that precedes the first anchor in a shared file, and
 * for a file outside the reading order. */
export interface ReadingPosition { spineIndex: number; stop: number }

const decode = (value: string): string => {
  try { return decodeURIComponent(value); } catch { return value; }
};
const fragmentOf = (href: string): string => {
  const at = href.indexOf('#');
  return at < 0 ? '' : decode(href.slice(at + 1));
};
/** Package-relative path without query, fragment or dot segments. */
function resolvePath(base: string, href: string): string {
  const path = decode(href.split('#')[0].split('?')[0]);
  const parts: string[] = [];
  const from = path.startsWith('/') ? [] : decode(base).split('/').slice(0, -1);
  for (const part of [...from, ...path.split('/')]) {
    if (!part || part === '.') continue;
    if (part === '..' && parts.length && parts[parts.length - 1] !== '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

/** Find a spine file by full path. Links are relative to the contents file;
 * malformed books also use package-relative paths, or only a file name, which
 * is accepted when no other file shares it. */
function spineIndexFor(spine: readonly SpineItem[], href: string, navPath: string): number {
  const paths = spine.map(item => resolvePath('', item.href));
  for (const candidate of [resolvePath(navPath, href), resolvePath('', href)]) {
    const found = paths.indexOf(candidate);
    if (found >= 0) return found;
  }
  const name = resolvePath('', href).split('/').pop();
  const sameName = paths.flatMap((path, index) => path.split('/').pop() === name ? [index] : []);
  return sameName.length === 1 ? sameName[0] : -1;
}

/** Point every contents entry at the exact spine file, in the form EPUB.js
 * opens. Order, labels and numbering never change, so saved chapter numbers
 * stay valid. Entries outside the spine are left as they are. */
export function resolveToc(items: readonly ChapterItem[], spine: readonly SpineItem[], navPath = ''): ChapterItem[] {
  return items.map(item => {
    const index = spineIndexFor(spine, item.href, navPath);
    if (index < 0) return item;
    const fragment = fragmentOf(item.href);
    return { ...item, href: spine[index].href + (fragment ? '#' + fragment : '') };
  });
}

/** Every contents entry and every linear spine file, in reading order. Entries
 * for the same place become one stop, so Next always moves. */
export function buildReadingStops(toc: readonly ChapterItem[], spine: readonly SpineItem[]): ReadingStop[] {
  const indexes = new Map(spine.map((item, index) => [item.href, index]));
  const listed = new Map<number, ReadingStop[]>();
  toc.forEach((item, tocIndex) => {
    const at = item.href.indexOf('#');
    const spineIndex = indexes.get(at < 0 ? item.href : item.href.slice(0, at));
    if (spineIndex === undefined) return;
    const stops = listed.get(spineIndex) || [];
    if (stops.some(stop => stop.href === item.href)) return;
    stops.push({ spineIndex, href: item.href, fragment: at < 0 ? '' : item.href.slice(at + 1), tocIndex });
    listed.set(spineIndex, stops);
  });
  return spine.flatMap((item, spineIndex) => listed.get(spineIndex) ||
    (item.linear ? [{ spineIndex, href: item.href, fragment: '', tocIndex: -1 }] : []));
}

/** Work out which stop is on screen. anchorTop gives an anchor's distance below
 * the top of the view. The stop last opened stays current while its anchor is
 * visible, because a short final chapter may be unable to scroll to the top. */
export function locateReadingPosition(stops: readonly ReadingStop[], spineIndex: number,
  anchorTop: (fragment: string) => number, viewHeight: number, opened = -1): ReadingPosition {
  // Scrolling to an anchor can land a few pixels away from it.
  const tolerance = 8;
  const openedStop = stops[opened];
  if (openedStop?.spineIndex === spineIndex) {
    const top = anchorTop(openedStop.fragment);
    if (top >= -tolerance && top < viewHeight) return { spineIndex, stop: opened };
  }
  let stop = -1;
  let nearest = -Infinity;
  stops.forEach((candidate, index) => {
    if (candidate.spineIndex !== spineIndex) return;
    const top = anchorTop(candidate.fragment);
    if (top <= tolerance && top >= nearest) { stop = index; nearest = top; }
  });
  return { spineIndex, stop };
}

/** The stop before or after a position, or -1 at either end of the book. */
export function adjacentStop(stops: readonly ReadingStop[], position: ReadingPosition, direction: 'next' | 'prev'): number {
  if (position.stop >= 0) {
    const index = position.stop + (direction === 'next' ? 1 : -1);
    return index < stops.length ? index : -1;
  }
  if (direction === 'next') return stops.findIndex(stop => stop.spineIndex >= position.spineIndex);
  return stops.filter(stop => stop.spineIndex < position.spineIndex).length - 1;
}

/** Going forward into a new file starts at its top, not at its first anchor, so
 * text that ends the previous chapter is not skipped. */
export function stopTarget(stops: readonly ReadingStop[], index: number, position: ReadingPosition): string {
  const stop = stops[index];
  const entersFile = position.spineIndex < stop.spineIndex && stops[index - 1]?.spineIndex !== stop.spineIndex;
  return entersFile ? stop.href.split('#')[0] : stop.href;
}

/** The contents entry being read. Unlisted files continue the entry before them. */
export function tocIndexAt(stops: readonly ReadingStop[], position: ReadingPosition): number {
  const last = position.stop >= 0 ? position.stop : adjacentStop(stops, position, 'prev');
  for (let index = last; index >= 0; index--) if (stops[index].tocIndex >= 0) return stops[index].tocIndex;
  return -1;
}

export function approximateProgress(index: number, spineLength: number, page = 1, totalPages = 1): number {
  if (spineLength <= 0) return 0;
  const fractionalPage = (Math.max(1, page) - 1) / Math.max(1, totalPages);
  return Math.max(0, Math.min(100, Math.round(((index + fractionalPage) / spineLength) * 1000) / 10));
}

/** Exclude EPUB cover/title/table-of-contents front matter from chapter navigation. */
export function firstRealChapterIndex(items: ChapterItem[], knownChapterCount?: number): number {
  let offset = 0;
  while (offset < items.length - 1 && /^(cover|title\s*page|table\s*of\s*contents|contents)$/i.test(items[offset].label.trim())) offset++;
  const countOffset = knownChapterCount && items.length > knownChapterCount ? items.length - knownChapterCount : 0;
  // Use a numeric count only when the extras resemble front-matter; EPUBs can
  // have nested navigation entries whose number exceeds the chapter count.
  return countOffset > 0 && countOffset <= offset ? Math.max(offset, countOffset) : offset;
}
