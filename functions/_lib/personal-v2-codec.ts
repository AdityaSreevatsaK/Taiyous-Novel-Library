/** Pure, non-writing v2 index codec. The gateway must not activate this
 * format until revision-pinned recovery and independent backup are accepted. */
export const V2_MANIFEST_PATH = 'data/personal/v2/manifest.json';
export const V2_MAX_SHARD_BYTES = 1024 * 1024;
export const V2_MAX_SHARD_RECORDS = 500;
const MAX_RECORDS = 20_000;
export const MAX_MANIFEST_BYTES = 256 * 1024;
const MAX_SHARDS = 1024;
const ROOT = 'data/personal/v2/';
const PATH = /^data\/personal\/(?:collections\.json|(?:progress|reviews)\/[0-9a-f]{24}\.json)$/;
const HASH = /^[0-9a-f]{64}$/;
const encoder = new TextEncoder();

export type IndexedRecord = { value: unknown; revision: string | null };
export type RecordValidator = (path: string, value: unknown) => boolean;
export type Descriptor = { path: string; count: number; bytes: number; sha256: string };
export type Manifest = { version: 2; count: number; shards: Descriptor[] };

const bytes = (s: string) => encoder.encode(s).byteLength;
const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const parse = (raw: string, limit: number): unknown => {
  if (bytes(raw) > limit) throw Error('Personal-state file exceeds byte limit');
  return JSON.parse(raw);
};
async function digest(raw: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(raw)))]
    .map(n => n.toString(16).padStart(2, '0')).join('');
}
function record(path: string, item: unknown, validate: RecordValidator): IndexedRecord {
  if (!PATH.test(path) || !object(item) || typeof item.revision !== 'string' ||
      !HASH.test(item.revision) || !validate(path, item.value)) {
    throw Error('Invalid personal-state record');
  }
  return { revision: item.revision, value: item.value };
}
export function v2Bucket(path: string): string {
  if (path.endsWith('/collections.json')) return 'collections/0';
  const match = path.match(/\/(progress|reviews)\/([0-9a-f]{24})\.json$/);
  if (!match) throw Error('Invalid personal-state path');
  return match[1] + '/' + match[2].slice(-1);
}
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!object(value)) return value;
  const result: Record<string, unknown> = Object.create(null);
  for (const key of Object.keys(value).sort()) result[key] = canonical(value[key]);
  return result;
}
function shardPath(group: string, page: number): string {
  return ROOT + group + '/' + String(page).padStart(4, '0') + '.json';
}
const SHARD_PREFIX = '{"version":2,"records":{';
const SHARD_SUFFIX = '}}\n';

/** Produce a deterministic, bounded manifest and shard map from validated v1
 * snapshots. Existing sidecar revisions and all JSON fields are preserved.
 * No network requests, commits, deletions or production migration. */
export async function encodeV2(
  records: Readonly<Record<string, IndexedRecord>>, validate: RecordValidator,
): Promise<Map<string, string>> {
  const keys = Object.keys(records).sort();
  if (keys.length > MAX_RECORDS) throw Error('Too many personal-state records');
  const groups = new Map<string, string[]>();
  for (const path of keys) {
    const group = v2Bucket(path);
    const entry = JSON.stringify(path) + ':' + JSON.stringify(canonical(record(path, records[path], validate)));
    if (bytes(SHARD_PREFIX + entry + SHARD_SUFFIX) > V2_MAX_SHARD_BYTES) {
      throw Error('Personal-state record exceeds shard limit');
    }
    const entries = groups.get(group) ?? [];
    entries.push(entry);
    groups.set(group, entries);
  }
  const files = new Map<string, string>();
  const shards: Descriptor[] = [];
  for (const group of [...groups.keys()].sort()) {
    let page = 0;
    let pending: string[] = [];
    let size = bytes(SHARD_PREFIX + SHARD_SUFFIX);
    async function flush() {
      if (!pending.length) return;
      const path = shardPath(group, page++);
      const raw = SHARD_PREFIX + pending.join(',') + SHARD_SUFFIX;
      shards.push({ path, count: pending.length, bytes: bytes(raw), sha256: await digest(raw) });
      files.set(path, raw);
      pending = [];
      size = bytes(SHARD_PREFIX + SHARD_SUFFIX);
    }
    for (const entry of groups.get(group)!) {
      const extra = bytes(entry) + (pending.length ? 1 : 0);
      if (pending.length >= V2_MAX_SHARD_RECORDS || size + extra > V2_MAX_SHARD_BYTES) await flush();
      size += bytes(entry) + (pending.length ? 1 : 0);
      pending.push(entry);
    }
    await flush();
  }
  const manifest: Manifest = { version: 2, count: keys.length, shards };
  const raw = JSON.stringify(manifest) + '\n';
  if (shards.length > MAX_SHARDS || bytes(raw) > MAX_MANIFEST_BYTES) throw Error('Personal-state manifest exceeds limit');
  files.set(V2_MANIFEST_PATH, raw);
  return files;
}

/** Validate the complete descriptor inventory before fetching any shard. */
export function parseV2Manifest(raw: string): Manifest {
  const manifest = parse(raw, MAX_MANIFEST_BYTES);
  if (!object(manifest) || manifest.version !== 2 ||
      typeof manifest.count !== 'number' || !Number.isSafeInteger(manifest.count) ||
      manifest.count < 0 || manifest.count > MAX_RECORDS ||
      !Array.isArray(manifest.shards) || manifest.shards.length > MAX_SHARDS) {
    throw Error('Invalid personal-state manifest');
  }
  const shards: Descriptor[] = [];
  const seen = new Set<string>();
  const pages = new Map<string, number>();
  let total = 0;
  for (const item of manifest.shards) {
    if (!object(item) || typeof item.path !== 'string' ||
        typeof item.count !== 'number' || !Number.isSafeInteger(item.count) ||
        item.count < 1 || item.count > V2_MAX_SHARD_RECORDS ||
        typeof item.bytes !== 'number' || !Number.isSafeInteger(item.bytes) ||
        item.bytes < 1 || item.bytes > V2_MAX_SHARD_BYTES ||
        typeof item.sha256 !== 'string' || !HASH.test(item.sha256) ||
        seen.has(item.path)) throw Error('Invalid personal-state shard descriptor');
    const match = item.path.match(/^data\/personal\/v2\/((?:progress|reviews)\/[0-9a-f]|collections\/0)\/(\d{4})\.json$/);
    if (!match || Number(match[2]) !== (pages.get(match[1]) ?? 0)) throw Error('Invalid personal-state shard path');
    pages.set(match[1], Number(match[2]) + 1);
    seen.add(item.path);
    total += item.count;
    shards.push({ path: item.path, count: item.count, bytes: item.bytes, sha256: item.sha256 });
  }
  if (total !== manifest.count) throw Error('Incomplete personal-state manifest');
  return { version: 2, count: total, shards };
}

/** Decode one descriptor-verified page; the reader must validate the manifest
 * at the same immutable provider revision before selecting a descriptor. */
export async function decodeV2Shard(
  descriptor: Descriptor, raw: string, validate: RecordValidator,
): Promise<Record<string, IndexedRecord>> {
  const match = descriptor.path.match(/^data\/personal\/v2\/((?:progress|reviews)\/[0-9a-f]|collections\/0)\/(\d{4})\.json$/);
  if (!match || bytes(raw) !== descriptor.bytes || await digest(raw) !== descriptor.sha256) {
    throw Error('Missing or corrupt personal-state shard');
  }
  const shard = parse(raw, V2_MAX_SHARD_BYTES);
  if (!object(shard) || shard.version !== 2 || !object(shard.records) ||
      Object.keys(shard.records).length !== descriptor.count ||
      descriptor.count < 1 || descriptor.count > V2_MAX_SHARD_RECORDS) {
    throw Error('Invalid personal-state shard');
  }
  const result: Record<string, IndexedRecord> = Object.create(null);
  for (const [path, entry] of Object.entries(shard.records)) {
    if (v2Bucket(path) !== match[1]) throw Error('Misrouted personal-state record');
    result[path] = record(path, entry, validate);
  }
  return result;
}

/** Verify the complete manifest before returning any records. The caller
 * supplies only files read at one immutable provider revision. */
export async function decodeV2(
  files: ReadonlyMap<string, string>, validate: RecordValidator,
): Promise<Record<string, IndexedRecord>> {
  const rawManifest = files.get(V2_MANIFEST_PATH);
  if (rawManifest === undefined) throw Error('Missing personal-state manifest');
  const manifest = parseV2Manifest(rawManifest);
  if (files.size !== manifest.shards.length + 1) throw Error('Invalid personal-state file inventory');
  const result: Record<string, IndexedRecord> = Object.create(null);
  let total = 0;
  for (const descriptor of manifest.shards) {
    const raw = files.get(descriptor.path);
    if (raw === undefined) throw Error('Missing personal-state shard');
    const page = await decodeV2Shard(descriptor, raw, validate);
    for (const [path, entry] of Object.entries(page)) {
      if (Object.hasOwn(result, path)) throw Error('Duplicate personal-state record');
      result[path] = entry;
      total++;
    }
  }
  if (total !== manifest.count) throw Error('Incomplete personal-state manifest');
  return result;
}
