import { describe, expect, it } from 'vitest';
import { applyReviewDomainPatch, reviewDomainSnapshots, type DomainPatch } from '../functions/_lib/personal-review-domains';

const original = { version: 1, bookId: 'a'.repeat(24), rating: 7, comments: 'Synthetic', updatedAt: 100, extension: 'preserved' };

describe('independent review revision domains', () => {
  it('merges disjoint offline rating, comment, tag, summary and shelf updates without clock ordering', async () => {
    const base = await reviewDomainSnapshots(original);
    const patches: DomainPatch[] = [
      { domain: 'rating', value: 9, baseRevision: base.rating.revision },
      { domain: 'comments', value: 'Changed', baseRevision: base.comments.revision },
      { domain: 'personalTags', value: ['Synthetic'], baseRevision: null },
      { domain: 'userDescription', value: 'New summary', baseRevision: null },
      { domain: 'shelfStatus', value: 'trying', baseRevision: null },
    ];
    let current: Record<string, unknown> = original;
    for (const patch of patches) {
      const result = await applyReviewDomainPatch(current, [patch], 50);
      if (!result.saved) throw Error('Unexpected conflict');
      current = result.value;
    }
    expect(current).toEqual({ ...original, rating: 9, comments: 'Changed', personalTags: ['Synthetic'], userDescription: 'New summary', shelfStatus: 'trying' });
  });
  it('rejects competing same-field edits atomically, despite a later device clock', async () => {
    const base = await reviewDomainSnapshots(original);
    const first = await applyReviewDomainPatch(original, [{ domain: 'rating', value: 9, baseRevision: base.rating.revision }], 200);
    if (!first.saved) throw Error('Unexpected conflict');
    const second = await applyReviewDomainPatch(first.value, [
      { domain: 'rating', value: 10, baseRevision: base.rating.revision },
      { domain: 'personalTags', value: ['Pending'], baseRevision: null },
    ], 999_999);
    expect(second).toEqual({ saved: false, conflicts: { rating: first.domains.rating } });
    expect(first.value.personalTags).toBeUndefined();
    expect(first.value.rating).toBe(9);
  });
  it('distinguishes missing optional fields from explicit clearing and handles idempotent retry', async () => {
    const patch: DomainPatch = { domain: 'shelfStatus', value: null, baseRevision: null };
    const first = await applyReviewDomainPatch(original, [patch], 200);
    if (!first.saved) throw Error('Unexpected conflict');
    expect(first.domains.shelfStatus.revision).not.toBeNull();
    const retry = await applyReviewDomainPatch(first.value, [patch], 300);
    expect(retry).toEqual(first);
    expect(first.domains.personalTags.revision).toBeNull();
  });
  it('rejects duplicates and out-of-range values', async () => {
    const base = await reviewDomainSnapshots(original);
    const patch: DomainPatch = { domain: 'rating', value: 9, baseRevision: base.rating.revision };
    await expect(applyReviewDomainPatch(original, [patch, patch], 200)).rejects.toThrow();
    await expect(applyReviewDomainPatch(original, [{ ...patch, value: 11 }], 200)).rejects.toThrow();
  });
});
