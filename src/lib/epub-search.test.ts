import { describe, expect, it } from 'vitest';
import { textMatches, searchEpub, MAX_SEARCH_QUERY } from './epub-search';

describe('local EPUB search', () => {
  it('matches literal text case-insensitively without interpreting regex syntax', () => {
    expect([...textMatches('A.b a.B ab', 'a.b')]).toEqual([{ start: 0, end: 3 }, { start: 4, end: 7 }]);
    expect([...textMatches('anything', '.*')]).toEqual([]);
  });
  it('uses original UTF-16 offsets and bounds query length', () => {
    expect([...textMatches('😀 Story story', 'STORY')]).toEqual([{ start: 3, end: 8 }, { start: 9, end: 14 }]);
    expect([...textMatches('anything', ' ')]).toEqual([]);
    expect([...textMatches('x'.repeat(200), 'x'.repeat(MAX_SEARCH_QUERY + 1))]).toEqual([]);
  });
  it('refuses non-archive sources before reading any section', async () => {
    await expect(searchEpub({ archived: false, spine: { spineItems: [] }, load: async () => { throw Error('unexpected load'); } },
      'story', new AbortController().signal, () => {})).rejects.toThrow('Only local EPUB');
  });
});
