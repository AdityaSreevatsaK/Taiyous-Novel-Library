/** Search only the already-open, local EPUB archive. Never mount chapter HTML. */
export const MAX_SEARCH_RESULTS = 100;
export const MAX_SEARCH_QUERY = 160;

export interface SearchSection {
  href: string;
  url: string;
  cfiFromRange(range: Range): string;
}
export interface SearchBook {
  archived: boolean;
  spine: { spineItems: SearchSection[] };
  load(path: string): Promise<Document>;
}
export interface TextHit {
  href: string;
  cfi: string;
  excerpt: string;
}
export interface SearchOutcome {
  hits: TextHit[];
  scanned: number;
  total: number;
  skipped: number;
  capped: boolean;
}

/** Literal, case-insensitive matches with original UTF-16 offsets for DOM Ranges. */
export function* textMatches(text: string, query: string): Generator<{ start: number; end: number }> {
  const needle = query.trim();
  if (!needle || needle.length > MAX_SEARCH_QUERY) return;
  const pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  for (const match of text.matchAll(pattern)) {
    const start = match.index!;
    yield { start, end: start + match[0].length };
  }
}

export async function searchEpub(
  book: SearchBook, query: string, signal: AbortSignal,
  onProgress: (scanned: number, total: number) => void,
): Promise<SearchOutcome> {
  if (!book.archived) throw new Error('Only local EPUB archives can be searched.');
  const sections = book.spine.spineItems;
  const result: SearchOutcome = { hits: [], scanned: 0, total: sections.length, skipped: 0, capped: false };
  if (!query.trim() || query.trim().length > MAX_SEARCH_QUERY) return result;
  for (const section of sections) {
    if (signal.aborted) return result;
    try {
      // Book.load reads from its archive when archived is true. Do not call
      // Section.load/unload: those mutate the live rendition's section state.
      const doc = await book.load(section.url);
      if (signal.aborted) return result;
      const body = doc.querySelector('body');
      if (!body) throw new Error('Section has no body');
      const walker = doc.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest('script, style, noscript, template, [hidden]')) continue;
        const text = node.nodeValue || '';
        for (const { start, end } of textMatches(text, query)) {
          if (result.hits.length >= MAX_SEARCH_RESULTS) {
            result.capped = true;
            return result;
          }
          const range = doc.createRange();
          range.setStart(node, start);
          range.collapse(true);
          result.hits.push({
            href: section.href, cfi: section.cfiFromRange(range),
            excerpt: (start > 45 ? '…' : '') +
              text.slice(Math.max(0, start - 45), Math.min(text.length, end + 65)).replace(/\s+/g, ' ') +
              (end + 65 < text.length ? '…' : ''),
          });
        }
      }
    } catch {
      if (signal.aborted) return result;
      result.skipped++;
    }
    result.scanned++;
    if (result.scanned % 10 === 0 || result.scanned === result.total) {
      onProgress(result.scanned, result.total);
      // Yield to the UI for cancellation, even when archive reads resolve quickly.
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
  }
  return result;
}
