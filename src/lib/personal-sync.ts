import type { LibraryBook } from '../types';
import {
  CloudPersonalConflict,
  fetchVersionedPersonalReview, fetchVersionedReadingProgress,
  writeVersionedPersonalReview, writeVersionedReadingProgress, writeReviewDomainPatches,
  type CloudPersonalReview, type CloudReadingProgress, type CloudRevisionSnapshot, type CloudSession,
} from './cloud';
import { decidePersonalSync } from './revision-sync';
import { tagKey } from './tags';
import { REVIEW_DOMAINS, reviewDomainSnapshots, type DomainPatch, type ReviewDomain } from './review-domains';

function hasLocalReading(book: LibraryBook): boolean {
  return book.progress > 0 || book.completedAt !== undefined || !!book.lastCfi || !!book.currentChapter ||
    book.currentChapterIndex !== undefined || book.currentChapterNumber !== undefined;
}
function sameReading(book: LibraryBook, remote: CloudReadingProgress): boolean {
  return book.progress === remote.progress &&
    (book.completedAt ?? null) === (remote.completedAt ?? null) &&
    (book.lastCfi ?? null) === remote.lastCfi &&
    JSON.stringify(book.epubPosition ?? null) === JSON.stringify(remote.epubPosition ?? null) &&
    JSON.stringify(book.previousEpubPosition ?? null) === JSON.stringify(remote.previousEpubPosition ?? null) &&
    (book.currentChapter ?? null) === remote.currentChapter &&
    (book.currentChapterIndex ?? null) === remote.currentChapterIndex &&
    (book.currentChapterNumber ?? null) === remote.currentChapterNumber;
}
function hasLocalReview(book: LibraryBook): boolean {
  return book.personalRating !== undefined || !!book.personalReview || book.shelfStatus === 'trying';
}
function sameReviewCore(book: LibraryBook, remote: CloudPersonalReview): boolean {
  return (book.personalRating ?? null) === remote.rating &&
    (book.personalReview ?? '') === remote.comments &&
    (book.shelfStatus ?? null) === (remote.shelfStatus ?? null);
}
function sameTags(a: readonly string[] = [], b: readonly string[] = []): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index]);
}
function sameReview(book: LibraryBook, remote: CloudPersonalReview): boolean {
  return sameReviewCore(book, remote) &&
    sameTags(book.personalTags, remote.personalTags) &&
    (book.userDescription ?? '') === (remote.userDescription ?? '');
}
function hasLocalMetadata(book: LibraryBook): boolean {
  return !!(book.personalTags?.length || book.userDescription);
}

/** Legacy browsers may have different local tags and a previously synced rating.
 * Preserve additions from both copies on first adoption, but never silently
 * select between two different custom summaries or truncate a tag union. */
function mergeLegacyMetadata(book: LibraryBook, remote: CloudPersonalReview): Pick<LibraryBook, 'personalTags' | 'userDescription'> | null {
  const tags = new Map<string, string>();
  for (const tag of [...(remote.personalTags ?? []), ...(book.personalTags ?? [])]) {
    if (!tags.has(tagKey(tag))) tags.set(tagKey(tag), tag);
  }
  if (tags.size > 50 || (book.userDescription && remote.userDescription &&
      book.userDescription !== remote.userDescription)) return null;
  return { personalTags: [...tags.values()], userDescription: book.userDescription || remote.userDescription };
}

function takeRemoteReading(book: LibraryBook, remote: CloudRevisionSnapshot<CloudReadingProgress>): LibraryBook {
  // A legacy local import can match a hosted novel by unique title + author
  // while retaining a different local EPUB ID. The server has already
  // validated the hosted bookId against the requested path, so copy the
  // position without replacing the browser's local IndexedDB identity.
  const position = remote.value;
  return { ...book, progress: position?.progress ?? 0,
    completedAt: position?.completedAt ?? undefined,
    currentChapter: position?.currentChapter ?? undefined,
    currentChapterIndex: position?.currentChapterIndex ?? undefined,
    currentChapterNumber: position?.currentChapterNumber ?? undefined,
    lastCfi: position?.lastCfi ?? undefined,
    epubPosition: position?.epubPosition ?? undefined, previousEpubPosition: position?.previousEpubPosition ?? undefined,
    lastOpenedAt: position?.lastOpenedAt ?? undefined,
    progressUpdatedAt: position?.updatedAt,
    progressCloudRevision: remote.revision,
    pendingProgressSync: false, progressSyncConflict: undefined };
}
function takeRemoteReview(book: LibraryBook, remote: CloudRevisionSnapshot<CloudPersonalReview>): LibraryBook {
  const note = remote.value;
  return { ...book,
    personalRating: note?.rating ?? undefined,
    personalReview: note?.comments ?? undefined,
    shelfStatus: note?.shelfStatus === 'trying' ? 'trying' : undefined,
    personalTags: note?.personalTags === undefined ? book.personalTags :
      sameTags(book.personalTags, note.personalTags) ? book.personalTags : note.personalTags,
    userDescription: note?.userDescription === undefined ? book.userDescription : note.userDescription,
    reviewMetadataSynced: note?.personalTags !== undefined && note?.userDescription !== undefined,
    personalReviewUpdatedAt: note?.updatedAt,
    reviewCloudRevision: remote.revision, reviewDomainRevisions: undefined, pendingReviewSync: false, reviewSyncConflict: undefined };
}

/** Store only per-field hashes of the last confirmed cloud values, not duplicate
 * private text. A new edit is never inferred from an unknown legacy baseline. */
async function adoptReview(book: LibraryBook, remote: CloudRevisionSnapshot<CloudPersonalReview>): Promise<LibraryBook> {
  const next = takeRemoteReview(book, remote);
  if (remote.reviewDomainsSupported === true && remote.value && next.reviewMetadataSynced) {
    const domains = await reviewDomainSnapshots({ ...remote.value });
    next.reviewDomainRevisions = Object.fromEntries(REVIEW_DOMAINS.map(domain => [domain, domains[domain].revision])) as Record<ReviewDomain, string | null>;
  }
  return next;
}

async function pendingReviewPatches(book: LibraryBook): Promise<DomainPatch[] | null> {
  const base = book.reviewDomainRevisions;
  if (!base || !book.reviewMetadataSynced ||
      !REVIEW_DOMAINS.every(domain => base[domain] === null ||
        (typeof base[domain] === 'string' && /^[0-9a-f]{64}$/.test(base[domain]!)))) return null;
  const values = {
    rating: book.personalRating ?? null,
    comments: (book.personalReview ?? '').trim().slice(0, 10000),
    personalTags: book.personalTags ?? [],
    userDescription: book.userDescription ?? '',
    shelfStatus: book.shelfStatus ?? null,
  };
  const desired = await reviewDomainSnapshots(values);
  const patches: DomainPatch[] = [];
  for (const domain of REVIEW_DOMAINS) {
    const value = desired[domain].value;
    if (value === undefined || desired[domain].revision === base[domain]) continue;
    // An absent optional legacy field and its UI default are equivalent
    // unless the user actually changes the field.
    if (base[domain] === null &&
        ((domain === 'shelfStatus' && value === null) ||
         (domain === 'personalTags' && Array.isArray(value) && !value.length) ||
         (domain === 'userDescription' && value === ''))) continue;
    patches.push({ domain, baseRevision: base[domain], value });
  }
  return patches;
}

/** Never resolve a concurrent edit based on device timestamps. */
export async function syncReadingRecord(
  repo: string, session: CloudSession, id: string, book: LibraryBook,
  bulkRecord?: CloudRevisionSnapshot<CloudReadingProgress>,
): Promise<LibraryBook> {
  if (session.via !== 'oauth') throw new Error('Sign in with Hugging Face to safely sync reading progress.');
  const remote = bulkRecord ?? await fetchVersionedReadingProgress(repo, id, session);
  if (book.progressSyncConflict) {
    return { ...book, pendingProgressSync: true, progressSyncConflict: remote };
  }
  const decision = decidePersonalSync(book, remote.value, !!book.pendingProgressSync,
    book.progressCloudRevision, remote.revision, hasLocalReading(book),
    (local, hosted) => sameReading(local, hosted));
  if (decision === 'unchanged') return book;
  if (decision === 'adopt') return takeRemoteReading(book, remote);
  if (decision === 'conflict') {
    return { ...book, pendingProgressSync: true, progressSyncConflict: remote };
  }
  try {
    const saved = await writeVersionedReadingProgress(repo, id, session, book, remote.revision);
    return { ...book, progressCloudRevision: saved.revision,
      pendingProgressSync: false, progressSyncConflict: undefined };
  } catch (error) {
    if (error instanceof CloudPersonalConflict) {
      return { ...book, pendingProgressSync: true,
        progressSyncConflict: error.snapshot as CloudRevisionSnapshot<CloudReadingProgress> };
    }
    throw error;
  }
}

export async function syncReviewRecord(
  repo: string, session: CloudSession, id: string, book: LibraryBook,
  bulkRecord?: CloudRevisionSnapshot<CloudPersonalReview>,
): Promise<LibraryBook> {
  if (session.via !== 'oauth') throw new Error('Sign in with Hugging Face to safely sync private notes.');
  const remote = bulkRecord ?? await fetchVersionedPersonalReview(repo, id, session);
  if (book.reviewSyncConflict) {
    return { ...book, pendingReviewSync: true, reviewSyncConflict: remote };
  }
  // Known domain baselines allow disjoint edits to reconcile even when the
  // whole review revision changed while this device was offline. An old
  // server or a pre-upgrade device stays on the conservative v1 path.
  if (book.pendingReviewSync && remote.value && remote.reviewDomainsSupported === true) {
    const patches = await pendingReviewPatches(book);
    if (patches !== null) {
      if (!patches.length) return adoptReview(book, remote);
      try {
        const saved = await writeReviewDomainPatches(repo, id, session, patches, book.personalReviewUpdatedAt ?? Date.now());
        return adoptReview(book, saved);
      } catch (error) {
        if (error instanceof CloudPersonalConflict) return { ...book, pendingReviewSync: true,
          reviewSyncConflict: error.snapshot as CloudRevisionSnapshot<CloudPersonalReview> };
        throw error;
      }
    }
  }
  const legacy = !book.reviewMetadataSynced;
  const decision = decidePersonalSync(book, remote.value, !!book.pendingReviewSync,
    book.reviewCloudRevision, remote.revision, hasLocalReview(book) || (!remote.value && hasLocalMetadata(book)),
    legacy ? sameReviewCore : sameReview);
  if (decision === 'conflict') {
    return { ...book, pendingReviewSync: true, reviewSyncConflict: remote };
  }
  let candidate = book;
  let upload = decision === 'upload' ||
    (legacy && remote.value === null && book.reviewCloudRevision == null && hasLocalMetadata(book));
  if (legacy && remote.value) {
    const metadata = mergeLegacyMetadata(book, remote.value);
    if (!metadata) return { ...book, pendingReviewSync: true, reviewSyncConflict: remote };
    candidate = { ...(upload ? book : takeRemoteReview(book, remote)), ...metadata };
    // Only create new fields for actual legacy edits. An untouched v1 record
    // needs no migration write, and the existing core review is retained.
    upload ||= !sameReview(candidate, remote.value);
  }
  if (!upload) {
    if (decision === 'adopt' || (legacy && remote.value)) return adoptReview(candidate, remote);
    return book;
  }
  try {
    const saved = await writeVersionedPersonalReview(repo, id, session, candidate, remote.revision);
    return adoptReview(candidate, saved);
  } catch (error) {
    if (error instanceof CloudPersonalConflict) {
      return { ...book, pendingReviewSync: true,
        reviewSyncConflict: error.snapshot as CloudRevisionSnapshot<CloudPersonalReview> };
    }
    throw error;
  }
}

/**
 * The owner explicitly chooses either a fresh cloud copy or a CAS-protected
 * overwrite from the current device. Racing updates leave the conflict intact.
 */
export async function resolveReadingConflict(
  repo: string, session: CloudSession, id: string, book: LibraryBook, choice: 'cloud' | 'device',
): Promise<LibraryBook> {
  const remote = await fetchVersionedReadingProgress(repo, id, session);
  if (choice === 'cloud') return takeRemoteReading(book, remote);
  // The user approved the version displayed in Settings. If a third device
  // changed it after that screen rendered, require a fresh comparison rather
  // than silently publishing over an update the user has never seen.
  if (!book.progressSyncConflict ||
      book.progressSyncConflict.revision !== remote.revision) {
    return { ...book, pendingProgressSync: true, progressSyncConflict: remote };
  }
  try {
    const saved = await writeVersionedReadingProgress(repo, id, session, book, remote.revision);
    return { ...book, progressCloudRevision: saved.revision,
      pendingProgressSync: false, progressSyncConflict: undefined };
  } catch (error) {
    if (error instanceof CloudPersonalConflict) {
      return { ...book, pendingProgressSync: true,
        progressSyncConflict: error.snapshot as CloudRevisionSnapshot<CloudReadingProgress> };
    }
    throw error;
  }
}

export async function resolveReviewConflict(
  repo: string, session: CloudSession, id: string, book: LibraryBook, choice: 'cloud' | 'device',
): Promise<LibraryBook> {
  const remote = await fetchVersionedPersonalReview(repo, id, session);
  if (choice === 'cloud') return adoptReview(book, remote);
  if (!book.reviewSyncConflict ||
      book.reviewSyncConflict.revision !== remote.revision) {
    return { ...book, pendingReviewSync: true, reviewSyncConflict: remote };
  }
  try {
    const saved = await writeVersionedPersonalReview(repo, id, session, book, remote.revision);
    return adoptReview(book, saved);
  } catch (error) {
    if (error instanceof CloudPersonalConflict) {
      return { ...book, pendingReviewSync: true,
        reviewSyncConflict: error.snapshot as CloudRevisionSnapshot<CloudPersonalReview> };
    }
    throw error;
  }
}
