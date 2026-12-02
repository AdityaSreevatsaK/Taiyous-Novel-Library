/** Independent review field revisions for a future v2 gateway.
 * Pure functions: no dataset reads/writes or changes to the v1 wire contract. */
export const REVIEW_DOMAINS = ['rating', 'comments', 'personalTags', 'userDescription', 'shelfStatus'] as const;
export type ReviewDomain = typeof REVIEW_DOMAINS[number];
type ReviewValue = number | string | string[] | null;
type Review = Record<string, unknown>;
export type DomainSnapshot = { value: ReviewValue | undefined; revision: string | null };
export type DomainPatch = { domain: ReviewDomain; baseRevision: string | null; value: ReviewValue };
export type PatchResult =
  | { saved: true; value: Review; domains: Record<ReviewDomain, DomainSnapshot> }
  | { saved: false; conflicts: Partial<Record<ReviewDomain, DomainSnapshot>> };
const HASH = /^[0-9a-f]{64}$/;

function valid(domain: ReviewDomain, value: unknown): value is ReviewValue {
  switch (domain) {
    case 'rating': return value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10);
    case 'comments': return typeof value === 'string' && value.length <= 10_000;
    case 'personalTags': return Array.isArray(value) && value.length <= 50 && value.every(t => typeof t === 'string' && !!t.trim() && t.length <= 45);
    case 'userDescription': return typeof value === 'string' && value.length <= 24_000;
    case 'shelfStatus': return value === null || value === 'trying';
  }
}
async function revision(domain: ReviewDomain, value: ReviewValue): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify([domain, value]));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))]
    .map(n => n.toString(16).padStart(2, '0')).join('');
}
export async function reviewDomainSnapshots(review: Readonly<Review>): Promise<Record<ReviewDomain, DomainSnapshot>> {
  const result = {} as Record<ReviewDomain, DomainSnapshot>;
  for (const domain of REVIEW_DOMAINS) {
    const value = review[domain];
    // Optional legacy fields remain absent; explicit null or [] is different.
    if (value === undefined && domain !== 'rating' && domain !== 'comments') {
      result[domain] = { value: undefined, revision: null };
      continue;
    }
    if (!valid(domain, value)) throw Error('Invalid review domain');
    const copy = Array.isArray(value) ? [...value] : value;
    result[domain] = { value: copy, revision: await revision(domain, copy) };
  }
  return result;
}

/** Compare all supplied domain revisions against one observed review.
 * Disjoint edits preserve each other; same-field collisions are returned
 * without a partial write. An already-applied identical edit is idempotent.
 * The caller must commit against its pinned dataset parent and retry CAS
 * failures with a freshly loaded review, never against a stale result. */
export async function applyReviewDomainPatch(
  current: Readonly<Review>, patches: readonly DomainPatch[], updatedAt: number,
): Promise<PatchResult> {
  if (current.version !== 1 || typeof current.bookId !== 'string' ||
      !/^[0-9a-f]{24}$/.test(current.bookId) ||
      typeof current.updatedAt !== 'number' || !Number.isFinite(current.updatedAt) || current.updatedAt < 0 ||
      !Number.isFinite(updatedAt) || updatedAt < 0 ||
      !patches.length || patches.length > REVIEW_DOMAINS.length) throw Error('Invalid review patch');
  const before = await reviewDomainSnapshots(current);
  const seen = new Set<ReviewDomain>();
  const conflicts: Partial<Record<ReviewDomain, DomainSnapshot>> = {};
  const value: Review = { ...current };
  let changed = false;
  for (const patch of patches) {
    if (!REVIEW_DOMAINS.includes(patch.domain) || seen.has(patch.domain) ||
        !valid(patch.domain, patch.value) ||
        !(patch.baseRevision === null || (typeof patch.baseRevision === 'string' && HASH.test(patch.baseRevision)))) {
      throw Error('Invalid review domain patch');
    }
    seen.add(patch.domain);
    const proposed = await revision(patch.domain, patch.value);
    const observed = before[patch.domain];
    if (proposed === observed.revision) continue;
    if (patch.baseRevision !== observed.revision) {
      conflicts[patch.domain] = observed;
      continue;
    }
    value[patch.domain] = Array.isArray(patch.value) ? [...patch.value] : patch.value;
    changed = true;
  }
  if (Object.keys(conflicts).length) return { saved: false, conflicts };
  if (changed) value.updatedAt = Math.max(updatedAt, current.updatedAt);
  return { saved: true, value, domains: await reviewDomainSnapshots(value) };
}
