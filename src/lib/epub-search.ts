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

// A text run crosses inline formatting, never paragraph or explicit line
// boundaries. Keep original UTF-16 offsets for CFI generation. No DOM mutation.
const BLOCK_BOUNDARY = 'address, article, aside, blockquote, dd, div, dl, dt, figcaption, figure, footer, form, h1, h2, h3, h4, h5, h6, header, hr, li, main, nav, ol, p, pre, section, table, tbody, td, th, thead, tr, ul';
const EXCLUDED = 'script, style, noscript, template, [hidden], [aria-hidden="true"]';
type TextRun = { text: string; nodes: { node: Node; start: number }[] };
function* textRuns(doc: Document, body: Element): Generator<TextRun> {
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === 1 && (node as Element).matches(EXCLUDED)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let parts: string[] = [];
  let nodes: TextRun['nodes'] = [];
  let length = 0;
  let block: Element | null = null;
  function take(): TextRun {
    const run = { text: parts.join(''), nodes };
    parts = [];
    nodes = [];
    length = 0;
    return run;
  }
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 1) {
      if ((node as Element).matches(BLOCK_BOUNDARY + ', br')) {
        if (length) yield take();
        block = null;
      }
      continue;
    }
    const value = node.nodeValue || '';
    if (!value) continue;
    const parent = node.parentElement?.closest(BLOCK_BOUNDARY) || body;
    if (parent !== block && length) yield take();
    block = parent;
    nodes.push({ node, start: length });
    parts.push(value);
    length += value.length;
  }
  if (length) yield take();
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
      for (const { text, nodes } of textRuns(doc, body)) {
        if (signal.aborted) return result;
        let index = 0;
        for (const { start, end } of textMatches(text, query)) {
          while (index + 1 < nodes.length && nodes[index + 1].start <= start) index++;
          const anchor = nodes[index];
          if (result.hits.length >= MAX_SEARCH_RESULTS) {
            result.capped = true;
            return result;
          }
          const range = doc.createRange();
          range.setStart(anchor.node, start - anchor.start);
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
