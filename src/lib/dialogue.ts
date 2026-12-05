import type { DialogueStyle, ReaderTheme } from '../types';

export const DIALOGUE_STYLES = ['original', 'italic', 'colour', 'both', 'weight'] as const;
export const DEFAULT_DIALOGUE_STYLE: DialogueStyle = 'both';
export function isDialogueStyle(value: unknown): value is DialogueStyle {
  return DIALOGUE_STYLES.some(style => style === value);
}

// Restrained colours with normal-text AA contrast against the actual EPUB paper.
export const DIALOGUE_COLOURS: Record<ReaderTheme, string> = {
  sepia: '#795025', light: '#81502d', dark: '#e7c38d', midnight: '#c4d9fa',
  ocean: '#245b7a', plum: '#e5b8d6', night: '#e4bf83', sage: '#38623e',
};

type Span = { start: number; end: number };
type Opening = { block: number; offset: number; open: string; close: string };
const quotes: Record<string, string> = { '"': '"', '“': '”', "'": "'", '‘': '’', '「': '」', '『': '』', '«': '»' };
const word = (c: string) => /[\p{L}\p{N}\p{M}]/u.test(c);

/** Balanced typographic quote ranges in UTF-16 offsets, preserving source
 * text and inline markup. Ambiguous unmatched quotations remain unstyled. */
export function dialogueRanges(blocks: readonly string[]): Span[][] {
  const result: Span[][] = blocks.map(() => []);
  let pending: Opening | undefined;
  let carried = 0;
  for (let block = 0; block < blocks.length; block++) {
    const text = blocks[block];
    if (pending && (block - pending.block > 12 || carried > 16000)) pending = undefined;
    const first = text.search(/\S/);
    for (let i = 0; i < text.length; i++) {
      const char = text[i], prev = text[i - 1] || '', next = text[i + 1] || '';
      if (pending) {
        // A repeated opening mark on the next paragraph continues speech.
        if (block > pending.block && i === first && char === pending.open) continue;
        if (char !== pending.close || !prev || /\s/u.test(prev)) continue;
        if ((char === "'" || char === '’' || char === '"') && word(next)) continue;
        for (let b = pending.block; b <= block; b++) {
          const start = b === pending.block ? pending.offset : 0;
          const end = b === block ? i + 1 : blocks[b].length;
          if (end > start) result[b].push({ start, end });
        }
        pending = undefined;
        carried = 0;
      } else if (Object.hasOwn(quotes, char) && next && !/\s/u.test(next) && !word(prev)) {
        pending = { block, offset: i, open: char, close: quotes[char] };
        carried = 0;
      }
    }
    if (pending) carried += text.length;
  }
  return result;
}
