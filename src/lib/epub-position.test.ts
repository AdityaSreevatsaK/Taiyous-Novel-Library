import { describe, expect, it } from 'vitest';
import { fingerprintEpub, planEpubResume } from './epub-position';

const a = 'a'.repeat(64), b = 'b'.repeat(64);
const chapters = [{ label: 'Chapter 1', href: 'one.xhtml', level: 0 }, { label: 'Chapter 2', href: 'two.xhtml', level: 0 }];
const cfi = 'epubcfi(/6/4!/4/2:10)';
describe('EPUB edition-aware resume', () => {
  it('hashes the exact bytes and preserves matching and legacy CFIs', async () => {
    expect(await fingerprintEpub(new TextEncoder().encode('abc').buffer as ArrayBuffer)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(planEpubResume({ lastCfi: cfi }, a, chapters).target).toBe(cfi);
    expect(planEpubResume({ lastCfi: cfi, epubPosition: { sha256: a } }, a, chapters).target).toBe(cfi);
  });
  it('does not reuse a foreign CFI; retains it and falls back to a known chapter', () => {
    const plan = planEpubResume({ lastCfi: cfi, epubPosition: { sha256: a, href: 'two.xhtml' } }, b, chapters);
    expect(plan.target).toBe('two.xhtml');
    expect(plan.previous).toEqual({ sha256: a, cfi });
    expect(plan.notice).toContain('edition has changed');
  });
  it('recovers a prior matching edition and respects explicit deep links', () => {
    const book = { lastCfi: cfi, epubPosition: { sha256: b }, previousEpubPosition: { sha256: a, cfi: 'epubcfi(/6/2)' } };
    expect(planEpubResume(book, a, chapters).target).toBe('epubcfi(/6/2)');
    expect(planEpubResume(book, a, chapters, 'two.xhtml').target).toBe('two.xhtml');
    expect(planEpubResume(book, a, chapters).previous).toEqual({ sha256: b, cfi });
  });
  it('uses a unique label or bounded chapter number and never a foreign CFI without a fingerprint', () => {
    const book = { lastCfi: cfi, epubPosition: { sha256: a }, currentChapter: 'Chapter 2' };
    expect(planEpubResume(book, undefined, chapters).target).toBe('two.xhtml');
    expect(planEpubResume({ ...book, currentChapter: 'Missing', currentChapterNumber: 2 }, b, chapters).target).toBe('two.xhtml');
    expect(planEpubResume({ ...book, currentChapter: 'Missing', currentChapterNumber: 999 }, b, chapters).target).toBe('one.xhtml');
  });
});
