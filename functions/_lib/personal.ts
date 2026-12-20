import { boundedRequestText, RequestTooLarge } from './request-body';
import { MAX_COLLECTION_MEMBERS, MAX_COLLECTIONS, MAX_PERSONAL_DOCUMENT_BYTES } from '../../src/lib/collection-limits';
import { validEpubPosition, validPreviousEpubPosition } from '../../src/lib/epub-position';
import { applyReviewDomainPatch, type DomainPatch } from './personal-review-domains';
import { commit, type CommitOperation } from '@huggingface/hub';

// Personal JSON writes can include a large materialised index. Avoid the SDK's
// default Xet WASM upload path inside Pages Functions; use the supported
// regular/basic/multipart transport, retaining provider preupload and CAS.
const PERSONAL_COMMIT_TRANSPORT = { useXet: false, useWebWorkers: false } as const;

/**
 * The version-1 JSON documents remain byte-for-byte compatible with the
 * Storage Controller. Only the transport uses an opaque content revision.
 * A client's wall clock is never an ordering or overwrite authority.
 */
const ORIGIN = 'https://huggingface.co';
const MAX_DOCUMENT_BYTES = MAX_PERSONAL_DOCUMENT_BYTES;
const PERSONAL_PATH = /^data\/personal\/(?:collections\.json|(?:progress|reviews)\/[0-9a-f]{24}\.json)$/;
const VALID_ID = /^[0-9a-f]{24}$/;
const VALID_COLLECTION_ID = /^[a-zA-Z0-9_-]{8,100}$/;
const HASH = /^[0-9a-f]{64}$/;
type Snapshot = { revision: string | null; value: unknown | null };
type ResponseFactory = (value: unknown, status?: number) => Response;

export function validDocument(path: string, value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (v.version !== 1) return false;
  if (path.endsWith('/collections.json')) {
    if (!Array.isArray(v.collections) || v.collections.length > MAX_COLLECTIONS) return false;
    const seen = new Set<string>();
    for (const item of v.collections) {
      if (!item || typeof item !== 'object') return false;
      const c = item as Record<string, unknown>;
      if (typeof c.id !== 'string' || !VALID_COLLECTION_ID.test(c.id) || seen.has(c.id) ||
          (c.parentId !== undefined && (typeof c.parentId !== 'string' || !VALID_COLLECTION_ID.test(c.parentId) || c.parentId === c.id)) ||
          typeof c.name !== 'string' || !c.name.trim() || c.name.length > 90 ||
          !Array.isArray(c.bookIds) || c.bookIds.length > MAX_COLLECTION_MEMBERS ||
          c.bookIds.some(id => typeof id !== 'string' || !VALID_ID.test(id)) ||
          typeof c.updatedAt !== 'number' || !Number.isFinite(c.updatedAt) || c.updatedAt < 0 ||
          (c.deleted !== undefined && typeof c.deleted !== 'boolean')) return false;
      seen.add(c.id);
    }
    return true;
  }
  const id = path.split('/').at(-1)?.slice(0, 24);
  if (v.bookId !== id || !VALID_ID.test(String(v.bookId))) return false;
  if (path.includes('/reviews/')) {
    return (v.rating === null ||
      (typeof v.rating === 'number' && Number.isInteger(v.rating) && v.rating >= 1 && v.rating <= 10)) &&
      typeof v.comments === 'string' && v.comments.length <= 10000 &&
      (v.personalTags === undefined || (Array.isArray(v.personalTags) && v.personalTags.length <= 50 &&
        v.personalTags.every(tag => typeof tag === 'string' && !!tag.trim() && tag.length <= 45))) &&
      (v.userDescription === undefined || (typeof v.userDescription === 'string' && v.userDescription.length <= 24000)) &&
      (v.shelfStatus === undefined || v.shelfStatus === null || v.shelfStatus === 'trying') &&
      typeof v.updatedAt === 'number' && Number.isFinite(v.updatedAt) && v.updatedAt >= 0;
  }
  const text = (x: unknown, limit: number) => x === null || (typeof x === 'string' && x.length <= limit);
  const integer = (x: unknown) => x === null || (typeof x === 'number' && Number.isSafeInteger(x) && x >= 0);
  return typeof v.progress === 'number' && Number.isFinite(v.progress) && v.progress >= 0 && v.progress <= 100 &&
    text(v.currentChapter, 600) && text(v.lastCfi, 4000) &&
    validEpubPosition(v.epubPosition) && validPreviousEpubPosition(v.previousEpubPosition) &&
    integer(v.currentChapterIndex) && integer(v.currentChapterNumber) &&
    integer(v.lastOpenedAt) && integer(v.updatedAt) && v.updatedAt !== null &&
    (v.completedAt === undefined || integer(v.completedAt));
}

async function contentRevision(bytes: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bytes));
  return [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('');
}


/** A compact private, immutable-revision materialised view. Existing per-book
 * files remain untouched as recoverable legacy copies. Normal GETs never
 * probe missing individual IDs. */
const INDEX_PATH = 'data/personal/state.json';
const INDEX_LIMIT = 8 * 1024 * 1024;
const TREE_LIMIT = 1000;
const LEGACY_LIMIT = 950;
export type PersonalSnapshot = { value: unknown | null; revision: string | null };
export interface PersonalState {
  version: 1;
  records: Record<string, PersonalSnapshot>;
}
type CurrentState = { sha: string; materialised: boolean; data: PersonalState };
const encoder = new TextEncoder();

export async function datasetRevision(repo: string, token: string): Promise<string> {
  const response = await fetch(ORIGIN + '/api/datasets/' + repo, {
    headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
  });
  if (!response.ok) throw new Error('Unable to inspect private dataset');
  const info = await response.json() as { private?: unknown; sha?: unknown };
  if (info.private !== true || typeof info.sha !== 'string' || !/^[0-9a-f]{40}$/.test(info.sha)) {
    throw new Error('Private dataset revision cannot be verified');
  }
  return info.sha;
}

export async function pinnedFile(repo: string, token: string, sha: string, path: string): Promise<Response> {
  const response = await fetch(ORIGIN + '/datasets/' + repo + '/resolve/' + sha + '/' + path, {
    headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
  });
  return response;
}

function validateState(value: unknown): PersonalState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid personal-state index');
  const index = value as Record<string, unknown>;
  if (index.version !== 1 || !index.records || typeof index.records !== 'object' || Array.isArray(index.records)) {
    throw new Error('Unsupported personal-state index');
  }
  const records = Object.create(null) as Record<string, PersonalSnapshot>;
  const entries = Object.entries(index.records as Record<string, unknown>);
  if (entries.length > LEGACY_LIMIT) throw new Error('Personal-state index is too large');
  for (const [path, item] of entries) {
    if (!PERSONAL_PATH.test(path) || !item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Invalid personal-state record key');
    }
    const record = item as Record<string, unknown>;
    if (typeof record.revision !== 'string' || !HASH.test(record.revision) ||
        !validDocument(path, record.value)) {
      throw new Error('Malformed personal-state record');
    }
    records[path] = { value: record.value, revision: record.revision };
  }
  return { version: 1, records };
}

async function listLegacyInventory(repo: string, token: string, sha: string): Promise<{ paths: string[]; fileVersions: Record<string, string> }> {
  const url = ORIGIN + '/api/datasets/' + repo + '/tree/' + sha + '/data/personal' +
    '?recursive=true&limit=' + TREE_LIMIT;
  // HF's tree listing is cursor-paginated. Follow every authenticated page
  // at the *same immutable revision*; an incomplete enumeration must never
  // be materialised as an authoritative index.
  let nextUrl: string | null = url;
  const visited = new Set<string>();
  const pathsFound: string[] = [];
  const fileVersions: Record<string, string> = Object.create(null);
  const seenPaths = new Set<string>();
  let totalEntries = 0;
  while (nextUrl) {
    if (visited.has(nextUrl) || visited.size > 20) throw new Error('Personal-data pagination cycle detected');
    visited.add(nextUrl);
    const tree = await fetch(nextUrl, {
      headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
    });
    if (tree.status === 404 && visited.size === 1) {
      return { paths: [], fileVersions };
    }
    if (!tree.ok) throw new Error('Cannot list existing private personal documents');
    const listing: unknown = await tree.json();
    if (!Array.isArray(listing)) throw new Error('Invalid personal-data directory listing');
    totalEntries += listing.length;
    if (totalEntries > LEGACY_LIMIT) {
      throw new Error('Personal-data tree exceeds safe migration limit; no files were changed.');
    }
    for (const row of listing) {
      if (row && typeof row === 'object' && typeof row.path === 'string' &&
          (row.type === 'file' || row.type === 'blob') && PERSONAL_PATH.test(row.path)) {
        if (seenPaths.has(row.path)) throw new Error('Duplicate private document in tree listing');
        seenPaths.add(row.path);
        pathsFound.push(row.path);
        // The Hub tree supplies the immutable Git blob OID, including the
        // pointer object for LFS/Xet-backed files. This is a reuse hint, not
        // the SHA-256 content revision used for personal-write CAS. Older or
        // incomplete metadata is safe: the client reads that file again.
        if (typeof row.oid === 'string' && /^[a-f0-9]{40}$/.test(row.oid)) {
          fileVersions[row.path] = row.oid;
        }
      }
    }
    const linkHeader = tree.headers.get('Link') ?? '';
    const nextLink = linkHeader.match(/<([^>]+)>;\s*rel="?next"?/i);
    if (!nextLink) {
      // If exactly the server's maximum page size arrived without a next
      // link, assume truncation rather than silently losing private records.
      if (listing.length >= TREE_LIMIT) throw new Error('Incomplete personal-data tree listing');
      nextUrl = null;
    } else {
      const continuation = new URL(nextLink[1], ORIGIN);
      const expected = new URL(url);
      if (continuation.origin !== ORIGIN || continuation.pathname !== expected.pathname ||
          continuation.searchParams.get('recursive') !== 'true') {
        throw new Error('Unsafe or incomplete personal-data pagination link');
      }
      nextUrl = continuation.href;
    }
  }
  if (pathsFound.length > LEGACY_LIMIT) throw new Error('Too many private personal documents');
  return { paths: pathsFound, fileVersions };
}

async function listLegacyPaths(repo: string, token: string, sha: string): Promise<string[]> {
  return (await listLegacyInventory(repo, token, sha)).paths;
}

const LEGACY_READ_BATCH = 10;

async function readLegacyRecords(repo: string, token: string, sha: string, selectedPaths?: readonly string[]): Promise<PersonalState> {
  const paths = selectedPaths ?? await listLegacyPaths(repo, token, sha);
  const records = Object.create(null) as Record<string, PersonalSnapshot>;
  let next = 0;
  let total = 0;
  const workers = Array.from({ length: Math.min(5, paths.length) }, async () => {
    while (next < paths.length) {
      const path = paths[next++];
      const response = await pinnedFile(repo, token, sha, path);
      if (!response.ok || Number(response.headers.get('Content-Length') || 0) > MAX_DOCUMENT_BYTES) {
        throw new Error('Unable to safely preserve an existing personal file: ' + path);
      }
      const raw = await response.text();
      const bytes = encoder.encode(raw).byteLength;
      if (bytes > MAX_DOCUMENT_BYTES) throw new Error('Private personal document exceeds limit');
      total += bytes;
      if (total > INDEX_LIMIT) throw new Error('Private data exceeds snapshot safety limit');
      let value: unknown;
      try { value = JSON.parse(raw); } catch { throw new Error('Private personal document is malformed'); }
      if (!validDocument(path, value)) throw new Error('Existing private record failed validation: ' + path);
      records[path] = { value, revision: await contentRevision(raw) };
    }
  });
  await Promise.all(workers);
  return { version: 1, records };
}

async function loadState(repo: string, token: string, sha: string, selectivePath?: string, indexResponse?: Response): Promise<CurrentState> {
  const response = indexResponse ?? await pinnedFile(repo, token, sha, INDEX_PATH);
  if (response.status === 404) {
    if (!selectivePath) return { sha, materialised: false, data: await readLegacyRecords(repo, token, sha) };
    // No index exists at this immutable parent. Read only the requested
    // sidecar; never publish a partial index or bypass an existing index.
    const records = Object.create(null) as Record<string, PersonalSnapshot>;
    const sidecar = await pinnedFile(repo, token, sha, selectivePath);
    if (sidecar.status !== 404) {
      if (!sidecar.ok || Number(sidecar.headers.get('Content-Length') || 0) > MAX_DOCUMENT_BYTES) {
        throw new Error('Cannot safely read requested private record');
      }
      const raw = await sidecar.text();
      if (encoder.encode(raw).byteLength > MAX_DOCUMENT_BYTES) throw new Error('Private record exceeds limit');
      const value: unknown = JSON.parse(raw);
      if (!validDocument(selectivePath, value)) throw new Error('Invalid private document');
      records[selectivePath] = { value, revision: await contentRevision(raw) };
    }
    return { sha, materialised: false, data: { version: 1, records } };
  }
  if (!response.ok || Number(response.headers.get('Content-Length') || 0) > INDEX_LIMIT) {
    throw new Error('Cannot safely read private personal-state index');
  }
  const raw = await response.text();
  if (encoder.encode(raw).byteLength > INDEX_LIMIT) throw new Error('Private personal-state index is too large');
  let jsonValue: unknown;
  try { jsonValue = JSON.parse(raw); } catch { throw new Error('Private personal-state index is malformed'); }
  return { sha, materialised: true, data: validateState(jsonValue) };
}

function stateBody(data: PersonalState): string {
  const content = JSON.stringify(data) + '\n';
  if (encoder.encode(content).byteLength > INDEX_LIMIT) throw new Error('Private index exceeds limit');
  return content;
}

/** Delete only the selected novel's index entries at the same pinned revision.
 * An absent legacy index needs no rewrite. A malformed index blocks deletion. */
export async function removeNovelFromPersonalIndex(repo:string, token:string, sha:string, id:string):Promise<CommitOperation[]> {
  if (!VALID_ID.test(id)) throw Error('Invalid novel ID');
  const response = await pinnedFile(repo, token, sha, INDEX_PATH);
  if (response.status === 404) return [];
  if (!response.ok || Number(response.headers.get('Content-Length') || 0) > INDEX_LIMIT) throw Error('Cannot verify personal index');
  const raw = await response.text();
  if (encoder.encode(raw).byteLength > INDEX_LIMIT) throw Error('Oversized personal index');
  const data = validateState(JSON.parse(raw));
  const records = {...data.records};
  const keys = ['data/personal/reviews/'+id+'.json','data/personal/progress/'+id+'.json'];
  if (!keys.some(key=>Object.hasOwn(records,key))) return [];
  for (const key of keys) delete records[key];
  return [{operation:'addOrUpdate',path:INDEX_PATH,content:new Blob([stateBody({version:1,records})],{type:'application/json'})}];
}

function atPath(data: PersonalState, path: string): Snapshot {
  return data.records[path] ?? { value: null, revision: null };
}

/** Bulk read is ONE browser request, not two speculative GETs per novel.
 * Initial migration enumerates ONLY actual, existing sidecars. Later loads
 * read a single materialised index at a pinned HF revision. */
export async function personalBulkRequest(
  request: Request, repo: string, token: string, json: ResponseFactory,
): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return json({ error: 'Unsupported method' }, 405);
  }
  if (request.method === 'POST') {
    const origin = new URL(request.url).origin;
    if (request.headers.get('Origin') !== origin ||
        request.headers.get('X-Taiyou-Request') !== 'personal-sync') {
      return json({ error: 'Same-origin migration request required' }, 403);
    }
    if (Number(request.headers.get('Content-Length') || '0') > 128) return json({ error: 'Invalid migration request' }, 413);
    let data: unknown;
    try { data = JSON.parse(await boundedRequestText(request, 128)); }
    catch (reason) { return json({ error: 'Invalid migration request' }, reason instanceof RequestTooLarge ? 413 : 400); }
    if (!data || typeof data !== 'object' || (data as Record<string, unknown>).operation !== 'bootstrap') {
      return json({ error: 'Unsupported personal-state operation' }, 400);
    }
  }
  let readStage = 'dataset-revision';
  try {
    const sha = await datasetRevision(repo, token);
    const query = new URL(request.url).searchParams;
    // Opt-in read-only protocol: no full sidecar scan in a single Worker.
    // Every batch is limited to ten allowlisted files, with the same pinned
    // revision. Never treat an incomplete batch as a complete snapshot.
    if (request.method === 'GET' && query.get('mode') === 'bounded-v1') {
      const revision = query.get('revision');
      const paths = query.getAll('path');
      const knownRevision = query.get('knownRevision');
      if (knownRevision !== null && (!/^[a-f0-9]{40}$/.test(knownRevision) || revision !== null || paths.length)) {
        return json({ error: 'Invalid cached personal-state revision' }, 400);
      }
      if (revision !== null || paths.length) {
        if (!revision || !/^[a-f0-9]{40}$/.test(revision) ||
            !paths.length || paths.length > LEGACY_READ_BATCH ||
            new Set(paths).size !== paths.length || paths.some(path => !PERSONAL_PATH.test(path))) {
          return json({ error: 'Invalid personal-state batch' }, 400);
        }
        // Refuse arbitrary historical commits and changes mid-snapshot. The
        // client restarts the read on 409; never combine different revisions.
        if (sha !== revision) return json({ error: 'Personal-state revision changed', code: 'snapshot-changed' }, 409);
        readStage = 'legacy-batch';
        const data = await readLegacyRecords(repo, token, sha, paths);
        return json({ ...data, materialised: false, reviewDomainsSupported: true, revision });
      }
      // Authentication and private dataset revision verification have already
      // succeeded. An exact immutable revision needs no index/tree/file reads.
      // Never return unchanged for a different revision or a batch request.
      if (knownRevision === sha) return json({ version: 1, mode: 'unchanged-v1', revision: sha });
      readStage = 'index';
      const index = await pinnedFile(repo, token, sha, INDEX_PATH);
      if (index.status === 404) {
        readStage = 'legacy-inventory';
        const { paths, fileVersions } = await listLegacyInventory(repo, token, sha);
        return json({ version: 1, mode: 'legacy-batches-v1', revision: sha,
          paths, fileVersions, batchSize: LEGACY_READ_BATCH, materialised: false, reviewDomainsSupported: true });
      }
      const state = await loadState(repo, token, sha, undefined, index);
      return json({ ...state.data, materialised: true, reviewDomainsSupported: true, revision: sha });
    }
    readStage = 'legacy-or-index';
    const state = await loadState(repo, token, sha);
    if (request.method === 'GET' || state.materialised) {
      return json({ ...state.data, materialised: state.materialised, reviewDomainsSupported: true });
    }
    // One-time non-destructive migration. The old per-novel files remain
    // available for recovery and the parent revision guards concurrent writes.
    await commit({
      ...PERSONAL_COMMIT_TRANSPORT,
      repo: { type: 'dataset', name: repo }, accessToken: token, parentCommit: sha,
      title: 'Create private personal-state index',
      operations: [{ operation: 'addOrUpdate', path: INDEX_PATH,
        content: new Blob([stateBody(state.data)], { type: 'application/json' }) }],
    });
    return json({ ...state.data, materialised: true, reviewDomainsSupported: true });
  } catch (error) {
    const message = String(error);
    return json({ error: /parent.commit|409|412|conflict/i.test(message)
      ? 'Personal state changed during migration. Refresh and retry; legacy records were retained.'
      : 'Personal-state migration/read could not be verified. Existing files were not changed.',
      ...(request.method === 'GET' ? { stage: readStage,
        reason: /too many subrequests|subrequest limit/i.test(message) ? 'subrequest-limit' :
          /timeout|timed out|abort/i.test(message) ? 'timeout' :
          /malformed|validation|invalid|unsupported/i.test(message) ? 'validation' :
          /limit|large|exceeds/i.test(message) ? 'capacity' : 'provider-or-transport' } : {}) },
    /parent.commit|409|412|conflict/i.test(message) ? 409 : 502);
  }
}

/**
 * All mutation checks happen on the server against an immutable HF dataset
 * revision, then commit(parentCommit). A changed target is returned as a 409
 * instead of being overwritten. An unrelated commit can be safely retried.
 */
/** Never expose upstream response bodies, URLs, tokens or private content. */
function commitFailureStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const e = error as { status?: unknown; statusCode?: unknown;
    response?: { status?: unknown }; httpResponse?: { status?: unknown; statusCode?: unknown } };
  const status = [e.httpResponse?.status, e.httpResponse?.statusCode, e.response?.status,
    e.status, e.statusCode].find(v => typeof v === 'number' && Number.isInteger(v) && v >= 400 && v <= 599);
  return typeof status === 'number' ? status : undefined;
}

export async function personalRequest(
  request: Request, repo: string, token: string, json: ResponseFactory,
): Promise<Response> {
  const url = new URL(request.url);
  let path: unknown;
  let expected: unknown;
  let value: unknown;
  let domainPatches: unknown;
  let domainUpdatedAt: unknown;
  let domainMode = false;
  let selectiveLegacy = false;
  if (request.method === 'GET') {
    path = url.searchParams.get('path');
  } else if (request.method === 'POST' || request.method === 'PATCH') {
    if (request.headers.get('Origin') !== url.origin ||
        request.headers.get('X-Taiyou-Request') !== 'personal-sync') {
      return json({ error: 'Same-origin personal sync is required' }, 403);
    }
    if (Number(request.headers.get('Content-Length') || 0) > MAX_DOCUMENT_BYTES) {
      return json({ error: 'Personal sync request too large' }, 413);
    }
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(await boundedRequestText(request, MAX_DOCUMENT_BYTES));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return json({ error: 'Invalid personal sync request' }, 400);
      }
      body = parsed as Record<string, unknown>;
    } catch (reason) { return json({ error: 'Invalid personal sync request' }, reason instanceof RequestTooLarge ? 413 : 400); }
    path = body.path;
    // New clients opt into bounded legacy sidecar writes. Legacy clients
    // retain their original atomic full-index bootstrap contract.
    selectiveLegacy = body.selectiveLegacy === true;
    expected = body.baseRevision;
    value = body.value;
    if (body.mode === 'review-domains-v1') {
      if (request.method !== 'PATCH' || 'value' in body || 'baseRevision' in body ||
          !Array.isArray(body.patches) || body.patches.length < 1 || body.patches.length > 5 ||
          typeof body.updatedAt !== 'number' || !Number.isFinite(body.updatedAt) || body.updatedAt < 0) {
        return json({ error: 'Invalid independent review patch' }, 400);
      }
      domainMode = true;
      domainPatches = body.patches;
      domainUpdatedAt = body.updatedAt;
    } else if ('mode' in body || !Object.prototype.hasOwnProperty.call(body, 'baseRevision') ||
        !(expected === null || (typeof expected === 'string' && HASH.test(expected)))) {
      return json({ error: 'A valid base revision is required' }, 400);
    }
  } else return json({ error: 'Unsupported method' }, 405);

  if (typeof path !== 'string' || !PERSONAL_PATH.test(path)) {
    return json({ error: 'Invalid personal sync path' }, 400);
  }
  if (domainMode && !path.includes('/reviews/')) {
    return json({ error: 'Independent patches require a review record' }, 400);
  }
  if (!domainMode && (request.method === 'POST' || request.method === 'PATCH') && !validDocument(path, value)) {
    return json({ error: 'Invalid private document' }, 400);
  }
  try {
    if (request.method === 'GET') {
      const sha = await datasetRevision(repo, token);
      const state = await loadState(repo, token, sha, path);
      const current = atPath(state.data, path);
      return json({ ...current, ...(path.includes('/reviews/') && current.value ? { reviewDomainsSupported: true } : {}) });
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const sha = await datasetRevision(repo, token);
      const state = await loadState(repo, token, sha, selectiveLegacy ? path : undefined);
      const current = atPath(state.data, path);
      const sidecarOnly = selectiveLegacy && !state.materialised;
      // Older installed PWAs do not know the new optional annotation fields.
      // Preserve omitted fields from the observed revision, never interpret
      // omission as deletion. Explicit [] or "" is still a valid edit.
      let candidate = value;
      const capability = path.includes('/reviews/') ? { reviewDomainsSupported: true } : {};
      if (domainMode) {
        if (!current.value) return json({ error: 'Review no longer exists', conflict: true, ...current }, 409);
        try {
          const result = await applyReviewDomainPatch(current.value as Record<string, unknown>,
            domainPatches as DomainPatch[], domainUpdatedAt as number);
          if (!result.saved) {
            return json({ error: 'Another device changed an edited review field', conflict: true,
              ...current, conflicts: result.conflicts, ...capability }, 409);
          }
          candidate = result.value;
        } catch {
          return json({ error: 'Invalid independent review patch' }, 400);
        }
        if (!validDocument(path, candidate)) return json({ error: 'Invalid private document' }, 400);
        if (JSON.stringify(candidate) === JSON.stringify(current.value)) {
          return json({ saved: true, ...current, ...capability });
        }
      } else if (path.includes('/reviews/') && current.value) {
        const previous = current.value as Record<string, unknown>;
        const incoming = value as Record<string, unknown>;
        candidate = { ...incoming,
          ...(incoming.personalTags === undefined && previous.personalTags !== undefined
            ? { personalTags: previous.personalTags } : {}),
          ...(incoming.userDescription === undefined && previous.userDescription !== undefined
            ? { userDescription: previous.userDescription } : {}),
          ...(incoming.shelfStatus === undefined && previous.shelfStatus !== undefined
            ? { shelfStatus: previous.shelfStatus } : {}),
        };
      }
      if (path.includes('/progress/') && current.value) {
        const previous = current.value as Record<string, unknown>;
        const incoming = candidate as Record<string, unknown>;
        // An older client cannot prove the edition of its new CFI. Never
        // bind the old fingerprint to it. Retain the verified prior CFI
        // instead, except on an explicit legacy position reset.
        if (incoming.epubPosition === undefined && incoming.previousEpubPosition === undefined &&
            !(incoming.progress === 0 && incoming.lastCfi === null && incoming.currentChapter === null)) {
          const known = previous.epubPosition as { sha256?: unknown } | null | undefined;
          const prior = known && typeof known.sha256 === 'string' &&
            typeof previous.lastCfi === 'string' && previous.lastCfi.startsWith('epubcfi(')
            ? { sha256: known.sha256, cfi: previous.lastCfi } : previous.previousEpubPosition;
          if (prior && validPreviousEpubPosition(prior)) candidate = { ...incoming, previousEpubPosition: prior };
        }
      }
      const content = JSON.stringify(candidate, null, 2) + '\n';
      if (encoder.encode(content).byteLength > MAX_DOCUMENT_BYTES) {
        return json({ error: 'Personal document too large' }, 413);
      }
      const revision = await contentRevision(content);
      if (!domainMode && current.revision !== expected) {
        // Idempotent recovery after an ambiguous successful commit is safe.
        if (current.revision === revision) return json({ saved: true, value: candidate, revision, ...capability });
        return json({ error: 'Another device changed this record', conflict: true, ...current }, 409);
      }
      // Exact idempotent acknowledgement also avoids a redundant write when
      // the caller's base is already the desired revision.
      if (current.revision === revision) return json({ saved: true, ...current, ...capability });
      // A selective legacy write may not silently exceed the supported
      // inventory. Only creation needs a pinned tree listing; existing
      // sidecars can be updated without reading unrelated files.
      const atCapacity = current.revision === null && (sidecarOnly
        ? (await listLegacyPaths(repo, token, sha)).length >= LEGACY_LIMIT
        : Object.keys(state.data.records).length >= LEGACY_LIMIT);
      if (atCapacity) {
        return json({ error: 'Personal-state record capacity reached; local changes were retained' }, 413);
      }
      const operations: CommitOperation[] = [{ operation: 'addOrUpdate', path,
        content: new Blob([content], { type: 'application/json' }) }];
      if (!sidecarOnly) {
        const records = { ...state.data.records, [path]: { value: candidate, revision } };
        operations.push({ operation: 'addOrUpdate', path: INDEX_PATH,
          content: new Blob([stateBody({ version: 1, records })], { type: 'application/json' }) });
      }
      // Capture only an enumerated upstream phase/status, never a URL, path,
      // request body, header, exception message, or private response content.
      let phase: 'prepare' | 'preupload' | 'storage' | 'commit' = 'prepare';
      let lastStatus: number | undefined;
      const observedFetch: typeof fetch = async (input, init) => {
        const address = new URL(input instanceof Request ? input.url : String(input));
        phase = address.origin === ORIGIN && address.pathname.includes('/preupload/')
          ? 'preupload' : address.origin === ORIGIN && address.pathname.includes('/commit/')
          ? 'commit' : 'storage';
        lastStatus = undefined;
        const response = await fetch(input, init);
        lastStatus = response.status;
        return response;
      };
      try {
        // The immutable parent CAS prevents racing bootstrap or catalogue
        // mutations. If an index exists, update it and its sidecar together.
        // If absent, the bounded legacy mode leaves it absent. Never replace
        // a complete index with a partial view.
        await commit({
          ...PERSONAL_COMMIT_TRANSPORT, fetch: observedFetch,
          repo: { type: 'dataset', name: repo }, accessToken: token,
          parentCommit: sha, title: 'Sync private personal data',
          operations,
        });
        return json({ saved: true, value: candidate, revision, ...capability });
      } catch (error) {
        const status = commitFailureStatus(error) ?? (lastStatus !== undefined && lastStatus >= 400 ? lastStatus : undefined);
        const failureKind = /too many subrequests|subrequest limit/i.test(String(error)) ? 'subrequest-limit' :
          /timeout|timed out|abort/i.test(String(error)) ? 'timeout' : status === undefined ? 'transport-or-response' : 'upstream-http';
        const diagnostic = { phase, stateMode: sidecarOnly ? 'legacy-sidecar' : state.materialised ? 'indexed' : 'legacy-bootstrap',
          failureKind, ...(status !== undefined ? { upstreamStatus: status } : {}) };
        console.warn('PERSONAL_WRITE_FAILURE', diagnostic);
        const conflict = status === 409 || status === 412 ||
          (status === undefined && /409|412|parent.commit|revision|conflict/i.test(String(error)));
        if (conflict) continue;
        if (status === 401 || status === 403) {
          return json({ error: 'Hugging Face rejected the write permission. Reconnect your Hugging Face account; local changes were retained',
            code: 'HF_WRITE_PERMISSION', ...diagnostic }, 502);
        }
        if (status === 429) {
          return json({ error: 'Hugging Face write rate limit reached; retry sync later. Local changes were retained',
            code: 'HF_WRITE_RATE_LIMIT', ...diagnostic }, 503);
        }
        // A network failure or upstream 5xx can happen after a successful
        // commit. Confirm the exact content revision at a fresh pinned parent
        // rather than resending a write whose outcome is unknown.
        if (status === undefined || status >= 500) {
          try {
            const observedSha = await datasetRevision(repo, token);
            const observed = atPath((await loadState(repo, token, observedSha, path)).data, path);
            if (observed.revision === revision) {
              return json({ saved: true, ...observed, ...capability });
            }
          } catch { /* Unconfirmed: keep local edit pending. */ }
          return json({ error: 'Hugging Face could not confirm the cloud write. Retry sync later; local changes were retained',
            code: 'HF_WRITE_UNCONFIRMED', ...diagnostic }, 502);
        }
        return json({ error: 'Hugging Face rejected the cloud write; local changes were retained',
          code: 'HF_WRITE_REJECTED', ...diagnostic }, 502);
      }
    }
    return json({ error: 'Dataset changed repeatedly; refresh without discarding local edits' }, 409);
  } catch {
    return json({ error: 'Private sync state could not be verified; local changes were not discarded' }, 502);
  }
}
