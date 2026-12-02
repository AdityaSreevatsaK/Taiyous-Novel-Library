/** Bookmarkable novel routes. UUIDs stay internal; public-facing paths use titles. */
import type { LibraryBook } from '../types';

type NamedBook = Pick<LibraryBook, 'id' | 'title'>;
export type LibraryRoute =
  | { page: 'library' }
  | { page: 'details'; id: string }
  | { page: 'reader'; id: string; chapter?: number }
  | { page: 'details'; slug: string }
  | { page: 'reader'; slug: string; chapter?: number };

const ID = '[0-9a-f]{24}';
const LEGACY_DETAILS = new RegExp('^/book/(' + ID + ')/?$');
const LEGACY_READER = new RegExp('^/book/(' + ID + ')/read(?:/chapter-([1-9][0-9]{0,5}))?/?$');
const NAMED_DETAILS = new RegExp('^/novels/([^/]+)/?$');
const NAMED_READER = new RegExp('^/novels/([^/]+)/read(?:/chapter-([1-9][0-9]{0,5}))?/?$');

/** Preserve non-Latin titles whilst removing punctuation and unsafe separators. */
export function slugifyNovelTitle(title: string): string {
  const text = title.normalize('NFKD').toLowerCase()
    .replace(/['\u2018\u2019\u02bc]/g, '')
    .replace(/\p{M}/gu, '');
  const words = text.match(/[\p{L}\p{N}]+/gu);
  const slug = Array.from((words || ['untitled']).join('-')).slice(0, 96).join('').replace(/-+$/, '');
  return slug || 'untitled';
}

/**
 * Name-only URLs for distinct titles. Identical titles get short stable ID
 * suffixes to prevent opening the wrong book. All internal data still uses IDs.
 */
export function novelSlug(book: NamedBook, catalogue: readonly NamedBook[]): string {
  if (!new RegExp('^' + ID + '$').test(book.id)) throw new Error('Invalid novel identifier');
  const base = slugifyNovelTitle(book.title);
  const matches = catalogue.filter(other => slugifyNovelTitle(other.title) === base);
  if (matches.length <= 1) return base;

  const bases = new Set(catalogue.map(other => slugifyNovelTitle(other.title)));
  for (let digits = 8; digits <= 24; digits += 4) {
    const candidate = base + '-' + book.id.slice(0, digits);
    if (!bases.has(candidate) && matches.every(other =>
      other.id === book.id || other.id.slice(0, digits) !== book.id.slice(0, digits))) {
      return candidate;
    }
  }
  throw new Error('Unable to distinguish duplicate novel titles');
}

/** Index one catalogue snapshot in linear time (six bounded prefix lengths).
 * Preserve the exact existing slug collision rules, including collisions
 * against unrelated titles. No global mutable cache or changed URLs. */
export function buildNovelRouteIndex(catalogue: readonly NamedBook[]): ReadonlyMap<string,string> {
  const groups = new Map<string, NamedBook[]>();
  const valid = new RegExp('^' + ID + '
export function namedNovelUrl(
  book: NamedBook, catalogue: readonly NamedBook[], reader = false, chapter?: number,
): string {
  return '/novels/' + encodeURIComponent(novelSlug(book, catalogue)) + chapterUrlSuffix(reader, chapter);
}

function chapterUrlSuffix(reader: boolean, chapter?: number): string {
  if (chapter !== undefined && (!reader || !Number.isInteger(chapter) || chapter < 1 || chapter > 999999)) {
    throw new Error('Invalid chapter number');
  }
  return reader ? '/read' + (chapter === undefined ? '' : '/chapter-' + chapter) : '';
}

/** Existing ID-based bookmarks are intentionally supported as legacy aliases. */
export function novelUrl(id: string, reader = false, chapter?: number): string {
  if (!new RegExp('^' + ID + '$').test(id)) throw new Error('Invalid novel identifier');
  return '/book/' + id + chapterUrlSuffix(reader, chapter);
}

function parseSlug(segment: string): string | null {
  try {
    const slug = decodeURIComponent(segment);
    if (slug.length > 160 || !/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug)) return null;
    if (slugifyNovelTitle(slug) !== slug) return null;
    return slug;
  } catch {
    return null;
  }
}

export function parseLibraryRoute(path: string): LibraryRoute {
  const legacyReader = LEGACY_READER.exec(path);
  if (legacyReader) return legacyReader[2]
    ? { page: 'reader', id: legacyReader[1], chapter: Number(legacyReader[2]) }
    : { page: 'reader', id: legacyReader[1] };
  const legacyDetails = LEGACY_DETAILS.exec(path);
  if (legacyDetails) return { page: 'details', id: legacyDetails[1] };
  const namedReader = NAMED_READER.exec(path);
  if (namedReader) {
    const slug = parseSlug(namedReader[1]);
    if (slug) return namedReader[2]
      ? { page: 'reader', slug, chapter: Number(namedReader[2]) }
      : { page: 'reader', slug };
  }
  const namedDetails = NAMED_DETAILS.exec(path);
  if (namedDetails) {
    const slug = parseSlug(namedDetails[1]);
    if (slug) return { page: 'details', slug };
  }
  return { page: 'library' };
}

export function resolveNovelRoute(route: LibraryRoute, books: readonly NamedBook[]): NamedBook | null {
  if (route.page === 'library') return null;
  if ('id' in route) return books.find(book => book.id === route.id) || null;
  const urls = buildNovelRouteIndex(books);
  const expected = '/novels/' + encodeURIComponent(route.slug);
  return books.find(book => urls.get(book.id) === expected) || null;
}
);
  for (const book of catalogue) {
    if (!valid.test(book.id)) throw new Error('Invalid novel identifier');
    const base = slugifyNovelTitle(book.title);
    const group = groups.get(base);
    if (group) group.push(book); else groups.set(base, [book]);
  }
  const urls = new Map<string,string>();
  for (const [base, group] of groups) {
    if (group.length === 1) {
      urls.set(group[0].id, '/novels/' + encodeURIComponent(base));
      continue;
    }
    const counts = new Map<string,number>();
    // Distinct IDs, not repeated occurrences, match novelSlug's semantics.
    const ids = new Set(group.map(book => book.id));
    for (const id of ids) for (let digits=8; digits<=24; digits+=4) {
      const prefix = id.slice(0,digits);
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
    for (const book of group) {
      let slug: string | undefined;
      for (let digits=8; digits<=24; digits+=4) {
        const prefix = book.id.slice(0,digits);
        const candidate = base + '-' + prefix;
        if (!groups.has(candidate) && counts.get(prefix) === 1) {
          slug = candidate; break;
        }
      }
      if (!slug) throw new Error('Unable to distinguish duplicate novel titles');
      urls.set(book.id, '/novels/' + encodeURIComponent(slug));
    }
  }
  return urls;
}

/** One-based chapter numbers are optional so existing /read links resume. */
export function namedNovelUrl(
  book: NamedBook, catalogue: readonly NamedBook[], reader = false, chapter?: number,
): string {
  return '/novels/' + encodeURIComponent(novelSlug(book, catalogue)) + chapterUrlSuffix(reader, chapter);
}

function chapterUrlSuffix(reader: boolean, chapter?: number): string {
  if (chapter !== undefined && (!reader || !Number.isInteger(chapter) || chapter < 1 || chapter > 999999)) {
    throw new Error('Invalid chapter number');
  }
  return reader ? '/read' + (chapter === undefined ? '' : '/chapter-' + chapter) : '';
}

/** Existing ID-based bookmarks are intentionally supported as legacy aliases. */
export function novelUrl(id: string, reader = false, chapter?: number): string {
  if (!new RegExp('^' + ID + '$').test(id)) throw new Error('Invalid novel identifier');
  return '/book/' + id + chapterUrlSuffix(reader, chapter);
}

function parseSlug(segment: string): string | null {
  try {
    const slug = decodeURIComponent(segment);
    if (slug.length > 160 || !/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(slug)) return null;
    if (slugifyNovelTitle(slug) !== slug) return null;
    return slug;
  } catch {
    return null;
  }
}

export function parseLibraryRoute(path: string): LibraryRoute {
  const legacyReader = LEGACY_READER.exec(path);
  if (legacyReader) return legacyReader[2]
    ? { page: 'reader', id: legacyReader[1], chapter: Number(legacyReader[2]) }
    : { page: 'reader', id: legacyReader[1] };
  const legacyDetails = LEGACY_DETAILS.exec(path);
  if (legacyDetails) return { page: 'details', id: legacyDetails[1] };
  const namedReader = NAMED_READER.exec(path);
  if (namedReader) {
    const slug = parseSlug(namedReader[1]);
    if (slug) return namedReader[2]
      ? { page: 'reader', slug, chapter: Number(namedReader[2]) }
      : { page: 'reader', slug };
  }
  const namedDetails = NAMED_DETAILS.exec(path);
  if (namedDetails) {
    const slug = parseSlug(namedDetails[1]);
    if (slug) return { page: 'details', slug };
  }
  return { page: 'library' };
}

export function resolveNovelRoute(route: LibraryRoute, books: readonly NamedBook[]): NamedBook | null {
  if (route.page === 'library') return null;
  if ('id' in route) return books.find(book => book.id === route.id) || null;
  return books.find(book => novelSlug(book, books) === route.slug) || null;
}
