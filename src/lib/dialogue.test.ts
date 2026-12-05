import { describe, expect, it } from 'vitest';
import { dialogueRanges } from './dialogue';

function quoted(...blocks: string[]) {
  return dialogueRanges(blocks).map((spans, i) => spans.map(span => blocks[i].slice(span.start, span.end)));
}
describe('dialogue recognition', () => {
  it('distinguishes balanced speech from narration and contractions', () => {
    expect(quoted('He said, “I don’t know.” She nodded.', 'He said "Wait," and left.'))
      .toEqual([['“I don’t know.”'], ['"Wait,"']]);
    expect(quoted("It isn't a dog's collar. The dogs' tails wagged.")).toEqual([[]]);
  });
  it('supports single quotes, nested quotation and common East Asian punctuation', () => {
    expect(quoted("He said, 'Don't go.'", '“She said ‘wait’.”', '「Ready?」')).toEqual([["'Don't go.'"], ['“She said ‘wait’.”'], ['「Ready?」']]);
  });
  it('supports several exchanges and continued speech across paragraphs', () => {
    expect(quoted('“Listen,” she said. “First,', '“you must remember this.” Then she left.'))
      .toEqual([['“Listen,”', '“First,'], ['“you must remember this.”']]);
    expect(quoted('"A longer speech', 'continues here." After.')).toEqual([['"A longer speech'], ['continues here."']]);
  });
  it('leaves ambiguous unmatched quotation and inch marks unchanged', () => {
    expect(quoted('The board is 6" wide.', '“Unfinished')).toEqual([[], []]);
    expect(quoted('No quotation at all.')).toEqual([[]]);
  });
  it('uses UTF-16 offsets without losing astral characters', () => {
    expect(quoted('Narration 🌙 “Hello 🌙.” After.')).toEqual([['“Hello 🌙.”']]);
  });
});
