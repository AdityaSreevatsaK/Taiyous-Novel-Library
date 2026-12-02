import { afterEach, describe, expect, it, vi } from 'vitest';
import { syncReadingRecord, syncReviewRecord } from './personal-sync';
import type { LibraryBook } from '../types';
import type { CloudSession } from './cloud';

const bookId = 'a'.repeat(24);
const first = 'a'.repeat(64);
const newer = 'b'.repeat(64);
const savedRevision = 'c'.repeat(64);
const session: CloudSession = {
  via: 'oauth', accessToken: '', expiresAt: Number.MAX_SAFE_INTEGER, username: 'fixture',
};
const localBook = (changes: Partial<LibraryBook> = {}): LibraryBook => ({
  id: bookId, title: 'Fixture book', author: 'Fixture',
  originalFileName: 'fixture.epub', importedAt: 1, size: 128, progress: 0, ...changes,
});
const progress = {
  version: 1, bookId, progress: 25, completedAt: null,
  currentChapter: 'Chapter 25', currentChapterIndex: 24, currentChapterNumber: 25,
  lastCfi: null, lastOpenedAt: 1_300_000, updatedAt: 1_300_000,
};

afterEach(() => vi.unstubAllGlobals());

describe('revision-aware progress and review sync', () => {
  it('uses independent field revisions for disjoint offline edits after a confirmed capable server snapshot', async () => {
    const initial = { version: 1 as const, bookId, rating: 7, comments: 'Original', updatedAt: 100,
      personalTags: ['Original'], userDescription: '', shelfStatus: null };
    const adopted = await syncReviewRecord('owner/private', session, bookId, localBook(),
      { value: initial, revision: first, reviewDomainsSupported: true });
    expect(adopted.reviewDomainRevisions?.rating).toMatch(/^[a-f0-9]{64}$/);
    const remote = { ...initial, rating: 9 };
    const calls: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, opts?: RequestInit) => {
      const body = JSON.parse(String(opts?.body));
      calls.push(body);
      expect(body.mode).toBe('review-domains-v1');
      expect(body).not.toHaveProperty('value');
      expect(body.patches).toEqual([{ domain: 'personalTags', baseRevision: adopted.reviewDomainRevisions!.personalTags, value: ['Local tag'] }]);
      return new Response(JSON.stringify({ value: { ...remote, personalTags: ['Local tag'] },
        revision: savedRevision, reviewDomainsSupported: true }));
    }));
    const merged = await syncReviewRecord('owner/private', session, bookId,
      { ...adopted, personalTags: ['Local tag'], pendingReviewSync: true, personalReviewUpdatedAt: 200 },
      { value: remote, revision: newer, reviewDomainsSupported: true });
    expect(merged.personalRating).toBe(9);
    expect(merged.personalTags).toEqual(['Local tag']);
    expect(merged.pendingReviewSync).toBe(false);
    expect(merged.reviewDomainRevisions?.rating).not.toBe(adopted.reviewDomainRevisions?.rating);
    expect(calls).toHaveLength(1);
  });

  it('publishes previously device-only tags even when an absent cloud review was already observed', async () => {
    const fetchMock = vi.fn(async (_url: unknown, opts?: RequestInit) => {
      const body = JSON.parse(String(opts?.body));
      expect(body.baseRevision).toBeNull();
      return new Response(JSON.stringify({ value: body.value, revision: savedRevision }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await syncReviewRecord('owner/private', session, bookId,
      localBook({ personalTags: ['Cheats'], reviewCloudRevision: null, pendingReviewSync: false }),
      { value: null, revision: null });
    expect(result.personalTags).toEqual(['Cheats']);
    expect(result.reviewMetadataSynced).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uploads legacy device tags without overwriting an existing cloud rating or comments', async () => {
    const remote = { version: 1 as const, bookId, rating: 8, comments: 'Existing cloud review', updatedAt: 100 };
    const calls: Array<{method: string; body?: any}> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, opts?: RequestInit) => {
      const body = opts?.body ? JSON.parse(String(opts.body)) : undefined;
      calls.push({ method: opts?.method || 'GET', body });
      return new Response(JSON.stringify({ value: body?.value ?? remote, revision: body ? savedRevision : newer }));
    }));
    const uploaded = await syncReviewRecord('owner/private', session, bookId, localBook({ personalTags: ['Cheats'] }));
    expect(uploaded.personalRating).toBe(8);
    expect(uploaded.personalReview).toBe('Existing cloud review');
    expect(uploaded.personalTags).toEqual(['Cheats']);
    expect(uploaded.reviewMetadataSynced).toBe(true);
    expect(calls[1].body.baseRevision).toBe(newer);
    const freshDevice = await syncReviewRecord('owner/private', session, bookId, localBook(),
      { value: calls[1].body.value, revision: savedRevision });
    expect(freshDevice.personalTags).toEqual(['Cheats']);
    expect(freshDevice.personalRating).toBe(8);
  });

  it('preserves tags from both legacy devices and flags competing summaries', async () => {
    const remote = { version: 1 as const, bookId, rating: null, comments: '', updatedAt: 100,
      personalTags: ['Adventure'], userDescription: 'Cloud summary' };
    const fetchMock = vi.fn(async (_url: unknown, opts?: RequestInit) => {
      const body = opts?.body ? JSON.parse(String(opts.body)) : undefined;
      return new Response(JSON.stringify({ value: body?.value ?? remote, revision: body ? savedRevision : newer }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const merged = await syncReviewRecord('owner/private', session, bookId, localBook({ personalTags: ['Cheats'] }));
    expect(merged.personalTags).toEqual(['Adventure', 'Cheats']);
    expect(merged.userDescription).toBe('Cloud summary');
    fetchMock.mockClear();
    const conflict = await syncReviewRecord('owner/private', session, bookId,
      localBook({ personalTags: ['Cheats'], userDescription: 'Device summary' }));
    expect(conflict.userDescription).toBe('Device summary');
    expect(conflict.reviewSyncConflict?.value?.userDescription).toBe('Cloud summary');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('adopts a confirmed tag removal on another device without re-adding it', async () => {
    const remote = { version: 1 as const, bookId, rating: null, comments: '', updatedAt: 100,
      personalTags: [], userDescription: '' };
    const result = await syncReviewRecord('owner/private', session, bookId,
      localBook({ personalTags: ['Cheats'], reviewMetadataSynced: true, reviewCloudRevision: first }),
      { value: remote, revision: newer });
    expect(result.personalTags).toEqual([]);
    expect(result.reviewCloudRevision).toBe(newer);
  });

  it('preserves local progress and the competing cloud copy despite remote clock skew', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, opts?: RequestInit) => {
      calls.push(opts?.method || 'GET');
      return new Response(JSON.stringify({ value: progress, revision: newer }));
    }));
    const result = await syncReadingRecord('owner/private', session, bookId,
      localBook({ progress: 65, progressUpdatedAt: 700_000,
        currentChapterNumber: 65, pendingProgressSync: true,
        progressCloudRevision: first }));
    expect(result.progress).toBe(65);
    expect(result.pendingProgressSync).toBe(true);
    expect(result.progressSyncConflict?.value?.progress).toBe(25);
    expect(calls).toEqual(['GET']);
  });

  it('sends the observed content revision in an authorised upload', async () => {
    const calls: Array<{method: string; body?: unknown}> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, opts?: RequestInit) => {
      const method = opts?.method || 'GET';
      const body = opts?.body ? JSON.parse(String(opts.body)) as unknown : undefined;
      calls.push({method,body});
      return new Response(JSON.stringify(method === 'GET'
        ? { value: progress, revision: newer }
        : { saved: true, value: (body as {value: unknown}).value, revision: savedRevision }));
    }));
    const result = await syncReadingRecord('owner/private', session, bookId,
      localBook({ progress: 82, completedAt: 12345, progressUpdatedAt: 700_000,
        pendingProgressSync: true, progressCloudRevision: newer }));
    expect(result.pendingProgressSync).toBe(false);
    expect(result.progressCloudRevision).toBe(savedRevision);
    expect((calls[1].body as {baseRevision: string}).baseRevision).toBe(newer);
    expect((calls[1].body as {value: {completedAt: number}}).value.completedAt).toBe(12345);
  });

  it('retains conflicting offline notes and does not publish them unattended', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, opts?: RequestInit) => {
      calls.push(opts?.method || 'GET');
      return new Response(JSON.stringify({
        value: {version: 1,bookId,rating: 8,comments: 'Other device',updatedAt: 1_300_000},
        revision: newer,
      }));
    }));
    const result = await syncReviewRecord('owner/private', session, bookId,
      localBook({ personalRating: 10, personalReview: 'My offline notes',
        personalReviewUpdatedAt: 700_000, reviewCloudRevision: first,
        pendingReviewSync: true }));
    expect(result.personalReview).toBe('My offline notes');
    expect(result.pendingReviewSync).toBe(true);
    expect(result.reviewSyncConflict?.value?.comments).toBe('Other device');
    expect(calls).toEqual(['GET']);
  });

  it('keeps a cloud Finished marker when adopting existing cloud progress', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      value: { ...progress, progress: 7, completedAt: 5000 }, revision: newer,
    }))));
    const result = await syncReadingRecord('owner/private', session, bookId,
      localBook({ progress: 0 }));
    expect(result.progress).toBe(7);
    expect(result.completedAt).toBe(5000);
    expect(result.progressCloudRevision).toBe(newer);
  });
});
