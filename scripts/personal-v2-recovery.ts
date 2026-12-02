/** Node-only, explicitly invoked recovery tooling. Do not import into the
 * Cloudflare request path: large recovery may exceed Worker subrequest limits.
 * All reads pin a single immutable revision. The only write entry point is
 * restricted to a newly created disposable private test dataset. */
import { commit } from '@huggingface/hub';
import { isDeepStrictEqual } from 'node:util';
import { datasetRevision, pinnedFile, validDocument } from '../functions/_lib/personal';
import { boundedText } from '../functions/_lib/personal-v2-gateway';
import { encodeV2, decodeV2, V2_MANIFEST_PATH, type IndexedRecord } from '../functions/_lib/personal-v2-codec';

const ORIGIN = 'https://huggingface.co';
const PATH = /^data\/personal\/(?:collections\.json|(?:progress|reviews)\/[0-9a-f]{24}\.json)$/;
const ROOT = 'data/personal/v2/';
const LEGACY_INDEX = 'data/personal/state.json';
const MAX_RECORDS = 20_000;
const MAX_TREE_PAGES = 200;
const MAX_TREE_BYTES = 2 * 1024 * 1024;
const MAX_RECORD_BYTES = 640 * 1024;
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
const MAX_INDEX_BYTES = 8 * 1024 * 1024;
const encoder = new TextEncoder();
const size = (raw: string) => encoder.encode(raw).byteLength;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
async function hash(raw: string) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(raw)))]
    .map(n => n.toString(16).padStart(2, '0')).join('');
}

async function inventory(repo: string, token: string, sha: string): Promise<string[]> {
  const first = new URL(ORIGIN + '/api/datasets/' + repo + '/tree/' + sha + '/data/personal?recursive=true&limit=1000');
  let next: URL | null = first;
  const seen = new Set<string>();
  const paths = new Set<string>();
  let entries = 0;
  while (next) {
    if (seen.has(next.href) || seen.size >= MAX_TREE_PAGES) throw Error('Incomplete recovery inventory');
    seen.add(next.href);
    const response = await fetch(next.href, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', redirect: 'error' });
    if (response.status === 404 && seen.size === 1) return [];
    const listing: unknown = JSON.parse(await boundedText(response, MAX_TREE_BYTES));
    if (!Array.isArray(listing)) throw Error('Invalid recovery inventory');
    entries += listing.length;
    if (entries > MAX_RECORDS + 2048) throw Error('Recovery inventory exceeds safety budget');
    for (const item of listing) {
      if (!object(item) || typeof item.path !== 'string' || typeof item.type !== 'string') throw Error('Malformed recovery inventory');
      if (item.path.startsWith(ROOT) || item.path === ROOT.slice(0,-1)) throw Error('V2 files already exist; refusing to stage over them');
      if (PATH.test(item.path)) {
        if (!['file','blob'].includes(item.type) || paths.has(item.path)) throw Error('Duplicate or invalid recovery sidecar');
        paths.add(item.path);
      } else if (['file','blob'].includes(item.type) && item.path !== LEGACY_INDEX &&
          item.path.startsWith('data/personal/')) throw Error('Unknown personal-state file; investigate before staging');
    }
    const link = (response.headers.get('Link') || '').match(/<([^>]+)>;\s*rel="?next"?/i);
    if (!link) {
      if (listing.length >= 1000) throw Error('Possibly truncated recovery inventory');
      next = null;
    } else {
      const url: URL = new URL(link[1], first);
      if (url.origin !== first.origin || url.pathname !== first.pathname ||
          url.username || url.password || url.searchParams.get('recursive') !== 'true') throw Error('Unsafe recovery continuation');
      next = url;
    }
  }
  if (paths.size > MAX_RECORDS) throw Error('Recovery record limit exceeded');
  return [...paths].sort();
}

export interface RecoveryPlan {
  sourceRevision: string;
  recordCount: number;
  files: Map<string,string>;
}
/** Read real sidecars, not the possibly stale legacy aggregate. If an
 * aggregate exists it must agree completely, including original byte hashes.
 * A disagreement is a recovery incident, not permission to select a winner. */
export async function planV2Recovery(repo: string, token: string): Promise<RecoveryPlan> {
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) throw Error('Invalid dataset identifier');
  const sha = await datasetRevision(repo, token);
  const paths = await inventory(repo, token, sha);
  const records: Record<string, IndexedRecord> = Object.create(null);
  let offset = 0, bytes = 0, failure: unknown;
  const worker = async () => {
    while (!failure && offset < paths.length) {
      const path = paths[offset++];
      try {
        const raw = await boundedText(await pinnedFile(repo, token, sha, path), MAX_RECORD_BYTES);
        bytes += size(raw);
        if (bytes > MAX_TOTAL_BYTES) throw Error('Recovery exceeds aggregate byte budget');
        const value: unknown = JSON.parse(raw);
        if (!validDocument(path, value)) throw Error('Invalid recovery record');
        records[path] = { value, revision: await hash(raw) };
      } catch (error) { failure = error; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, paths.length) }, worker));
  if (failure) throw failure;
  const legacy = await pinnedFile(repo, token, sha, LEGACY_INDEX);
  if (legacy.status !== 404) {
    const index: unknown = JSON.parse(await boundedText(legacy, MAX_INDEX_BYTES));
    if (!object(index) || index.version !== 1 || !object(index.records) ||
        Object.keys(index.records).length !== paths.length) throw Error('Legacy index inventory disagrees with sidecars');
    for (const path of paths) {
      const item = index.records[path];
      if (!object(item) || item.revision !== records[path].revision ||
          !isDeepStrictEqual(item.value, records[path].value)) throw Error('Legacy index disagrees with original sidecar');
    }
  }
  const files = await encodeV2(records, validDocument);
  const decoded = await decodeV2(files, validDocument);
  if (!isDeepStrictEqual(decoded, records)) throw Error('Recovery round trip did not preserve records');
  return { sourceRevision: sha, recordCount: paths.length, files };
}

/** Test-only write. Never invoke against production or an existing v2 state.
 * All operations are additive, parent-CAS protected, and verified at the new
 * revision. No source sidecars or legacy aggregate are changed or deleted. */
export async function stageDisposableV2(repo: string, token: string): Promise<{ revision: string; recordCount: number }> {
  if (!/^[a-zA-Z0-9_.-]+\/taiyou-disposable-sync-[a-f0-9]{10}$/.test(repo)) {
    throw Error('Staging is limited to the disposable integration dataset');
  }
  const plan = await planV2Recovery(repo, token);
  await commit({
    repo: { type: 'dataset', name: repo }, accessToken: token, parentCommit: plan.sourceRevision,
    title: 'Stage disposable personal-state v2 recovery',
    operations: [...plan.files].map(([path, raw]) => ({
      operation: 'addOrUpdate' as const, path, content: new Blob([raw], { type: 'application/json' }),
    })),
  });
  const revision = await datasetRevision(repo, token);
  if (revision === plan.sourceRevision) throw Error('Staging did not advance the dataset revision');
  for (const [path, expected] of plan.files) {
    const observed = await boundedText(await pinnedFile(repo, token, revision, path), size(expected));
    if (observed !== expected) throw Error('Staged shard verification failed');
  }
  if (!plan.files.has(V2_MANIFEST_PATH)) throw Error('Missing staged manifest');
  return { revision, recordCount: plan.recordCount };
}
