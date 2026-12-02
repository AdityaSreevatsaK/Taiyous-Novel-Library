import { afterEach, describe, expect, it, vi } from 'vitest';
import { personalV2PreviewRequest } from '../functions/_lib/personal-v2-gateway';
import { encodeV2, V2_MANIFEST_PATH, type IndexedRecord } from '../functions/_lib/personal-v2-codec';

const repo = 'synthetic/preview';
const sha = '1'.repeat(40);
const id = (n: number) => n.toString(16).padStart(24, '0');
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
function request(params = '', method = 'GET') {
  return personalV2PreviewRequest(new Request('https://example.test/api/library?action=personal-v2-preview' + params, { method }), repo, 'synthetic-token', json);
}
async function fixture(n: number) {
  const records: Record<string, IndexedRecord> = {};
  for (let i = 0; i < n; i++) {
    records['data/personal/progress/' + id(i) + '.json'] = { revision: 'a'.repeat(64), value: {
      version: 1, bookId: id(i), progress: 30, currentChapter: null, lastCfi: null,
      currentChapterIndex: null, currentChapterNumber: null, lastOpenedAt: null, updatedAt: 1,
    } };
  }
  const files = await encodeV2(records, () => true);
  const calls: string[] = [];
  let current = sha;
  let privateRepo = true;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (new Headers(init?.headers).get('Authorization') !== 'Bearer synthetic-token') throw Error('Missing authentication');
    if (url === 'https://huggingface.co/api/datasets/' + repo) return json({ sha: current, private: privateRepo });
    const prefix = 'https://huggingface.co/datasets/' + repo + '/resolve/' + current + '/';
    if (!url.startsWith(prefix)) throw Error('Unpinned request');
    const value = files.get(url.slice(prefix.length));
    return value === undefined ? new Response(null, { status: 404 }) : new Response(value);
  }));
  return { files, calls, records, change: () => { current = '2'.repeat(40); }, public: () => { privateRepo = false; } };
}
afterEach(() => vi.unstubAllGlobals());

describe('revision-pinned v2 preview gateway (synthetic)', () => {
  it('reads a 5000-record fixture one bounded shard at a time without legacy fanout', async () => {
    const f = await fixture(5000);
    const manifestResponse = await request();
    expect(manifestResponse.status).toBe(200);
    const { revision, manifest } = await manifestResponse.json() as { revision: string; manifest: { count: number; shards: { path: string; count: number }[] } };
    expect(revision).toBe(sha);
    expect(manifest.count).toBe(5000);
    expect(f.calls).toHaveLength(2);
    const recovered: Record<string, IndexedRecord> = {};
    for (const shard of manifest.shards) {
      const before = f.calls.length;
      const page = await request('&revision=' + revision + '&shard=' + encodeURIComponent(shard.path));
      expect(page.status).toBe(200);
      const body = await page.json() as { records: Record<string, IndexedRecord>; revision: string };
      expect(body.revision).toBe(sha);
      expect(Object.keys(body.records)).toHaveLength(shard.count);
      expect(f.calls.length - before).toBe(3);
      Object.assign(recovered, body.records);
    }
    expect(recovered).toEqual(f.records);
  }, 30_000);
  it('requires a restart when the dataset changes and rejects a public dataset', async () => {
    const f = await fixture(5);
    const path = JSON.parse(f.files.get(V2_MANIFEST_PATH)!).shards[0].path;
    f.change();
    expect((await request('&revision=' + sha + '&shard=' + path)).status).toBe(409);
    f.public();
    expect((await request()).status).toBe(502);
  });
  it('rejects unlisted paths, corrupt or oversized shards and non-GET requests', async () => {
    const f = await fixture(5);
    const path = JSON.parse(f.files.get(V2_MANIFEST_PATH)!).shards[0].path;
    expect((await request('&shard=' + path)).status).toBe(400);
    const before = f.calls.length;
    expect((await request('&revision=' + sha + '&shard=data/library.json')).status).toBe(400);
    expect(f.calls.length - before).toBe(2);
    f.files.set(path, f.files.get(path)! + ' ');
    expect((await request('&revision=' + sha + '&shard=' + path)).status).toBe(502);
    f.files.delete(V2_MANIFEST_PATH);
    expect((await request()).status).toBe(404);
    const count = f.calls.length;
    expect((await request('', 'POST')).status).toBe(405);
    expect(f.calls.length).toBe(count);
  });
});
