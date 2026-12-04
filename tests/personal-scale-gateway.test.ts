/** Deterministic scale tests for the SHIPPING private personal-state gateway.
 * Synthetic records only: never fetch a real Hugging Face dataset or token.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { commit } from '@huggingface/hub';
import { personalBulkRequest, personalRequest } from '../functions/_lib/personal';

vi.mock('@huggingface/hub', () => ({ commit: vi.fn() }));

const repo = 'synthetic-owner/scale-only-private';
const origin = 'https://isolated.example.test';
const statePath = 'data/personal/state.json';
const idAt = (index: number) => index.toString(16).padStart(24, '0');
const progressPath = (index: number) => 'data/personal/progress/' + idAt(index) + '.json';
const reviewPath = (index: number) => 'data/personal/reviews/' + idAt(index) + '.json';
const revision = (n: number) => n.toString(16).padStart(40, '0');

function progress(index: number, position = 25, updatedAt = 1000) {
  return {
    version: 1, bookId: idAt(index), progress: position, completedAt: null,
    currentChapter: null, currentChapterIndex: null, currentChapterNumber: null,
    lastCfi: null, lastOpenedAt: null, updatedAt,
  };
}
function review(index: number) {
  return {
    version: 1, bookId: idAt(index), rating: 7,
    comments: 'Synthetic record ' + index, shelfStatus: 'trying', updatedAt: 1000,
  };
}

const response = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status, headers: { 'Content-Type': 'application/json' },
  });

function privateScaleFixture(count: number) {
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    files.set(progressPath(i), JSON.stringify(progress(i)));
    files.set(reviewPath(i), JSON.stringify(review(i)));
  }
  let sha = revision(1);
  let commitCount = 0;
  let concurrentReads = 0;
  let maxConcurrentReads = 0;
  const urls: string[] = [];
  const paths = [...files.keys()].sort();

  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    if (url === 'https://huggingface.co/api/datasets/' + repo) {
      return response({ private: true, sha });
    }
    if (url.includes('/tree/' + sha + '/data/personal?')) {
      const parsed = new URL(url);
      const offset = Number(parsed.searchParams.get('cursor') || 0);
      if (!Number.isInteger(offset) || offset < 0) throw Error('Invalid synthetic tree cursor');
      const pageSize = 275;
      const slice = paths.slice(offset, offset + pageSize)
        .map(path => ({ type: 'file', path }));
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (offset + pageSize < paths.length) {
        parsed.searchParams.set('cursor', String(offset + pageSize));
        headers.set('Link', '<' + parsed.href + '>; rel="next"');
      }
      return new Response(JSON.stringify(slice), { status: 200, headers });
    }
    if (url.includes('/resolve/' + sha + '/')) {
      const path = url.split('/resolve/' + sha + '/')[1];
      const content = files.get(path);
      if (content === undefined) return new Response(null, { status: 404 });
      concurrentReads++;
      maxConcurrentReads = Math.max(concurrentReads, maxConcurrentReads);
      try {
        // Yield so the actual gateway's request limit is observable in CI.
        await Promise.resolve();
        await Promise.resolve();
        return new Response(content, {
          status: 200, headers: { 'Content-Length': String(Buffer.byteLength(content)) },
        });
      } finally {
        concurrentReads--;
      }
    }
    throw Error('Unexpected synthetic HF request ' + url);
  }));

  vi.mocked(commit).mockImplementation(async request => {
    if (request.parentCommit !== sha) throw Error('409 parentCommit mismatch');
    for (const operation of request.operations) {
      if (operation.operation !== 'addOrUpdate') throw Error('Destructive operation in scale test');
      const content = operation.content instanceof Blob
        ? await operation.content.text() : String(operation.content);
      files.set(operation.path, content);
    }
    commitCount++;
    sha = revision(commitCount + 1);
    return undefined as never;
  });

  return {
    files, urls,
    get commitCount() { return commitCount; },
    get maxConcurrentReads() { return maxConcurrentReads; },
    count,
  };
}

const bulk = (method: 'GET' | 'POST' = 'GET') =>
  personalBulkRequest(new Request(origin + '/api/library?action=personal-bulk', {
    method,
    ...(method === 'POST' ? {
      headers: {
        Origin: origin, 'X-Taiyou-Request': 'personal-sync',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ operation: 'bootstrap' }),
    } : {}),
  }), repo, 'synthetic-test-token', response);

const patch = (path: string, baseRevision: string | null, value: unknown) =>
  personalRequest(new Request(origin + '/api/library?action=personal', {
    method: 'PATCH',
    headers: {
      Origin: origin, 'X-Taiyou-Request': 'personal-sync',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ path, baseRevision, value }),
  }), repo, 'synthetic-test-token', response);

afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('large private catalogue personal-state safety (synthetic)', () => {
  it('preserves 840 legacy records, paginates completely, bounds reads and uses one indexed GET', async () => {
    const hub = privateScaleFixture(420); // 420 books x progress and review.
    const original = new Map(hub.files);

    const first = await bulk();
    expect(first.status).toBe(200);
    const firstBody = await first.json() as {
      records: Record<string, { revision: string; value: unknown }>;
      materialised: boolean;
    };
    expect(firstBody.materialised).toBe(false);
    expect(Object.keys(firstBody.records)).toHaveLength(840);
    expect(Object.keys(firstBody.records).sort()).toEqual([...original.keys()].sort());
    expect(hub.maxConcurrentReads).toBeLessThanOrEqual(8);
    expect(hub.maxConcurrentReads).toBeGreaterThan(1);
    // Four tree pages, one pinned dataset SHA, a single first-use state probe.
    expect(hub.urls.filter(url => url.includes('/tree/'))).toHaveLength(4);
    expect(hub.urls.filter(url => url.includes('/resolve/')).length).toBe(841);
    expect(hub.commitCount).toBe(0);

    const created = await bulk('POST');
    expect(created.status).toBe(200);
    expect((await created.json() as { materialised: boolean }).materialised).toBe(true);
    expect(hub.commitCount).toBe(1);
    // Bootstrap must retain all original, unmodified sidecars.
    for (const [name, bytes] of original) {
      expect(hub.files.get(name)).toBe(bytes);
    }

    hub.urls.length = 0;
    const repeat = await bulk();
    expect(repeat.status).toBe(200);
    const indexed = await repeat.json() as {
      records: Record<string, { revision: string; value: unknown }>; materialised: boolean;
    };
    expect(indexed.materialised).toBe(true);
    expect(Object.keys(indexed.records)).toHaveLength(840);
    expect(hub.urls.filter(url => url.includes('/tree/'))).toHaveLength(0);
    // One dataset revision lookup + one materialised index, not 840 record reads.
    expect(hub.urls.filter(url => url.includes('/resolve/'))).toHaveLength(1);
    expect(hub.urls).toHaveLength(2);

    const path = progressPath(419);
    const base = indexed.records[path].revision;
    const saved = await patch(path, base, progress(419, 82, 5000));
    expect(saved.status).toBe(200);
    expect(hub.commitCount).toBe(2);
    expect(vi.mocked(commit).mock.calls.every(([request]) => request.useXet === false && request.useWebWorkers === false)).toBe(true);
    expect(JSON.parse(hub.files.get(path)!).progress).toBe(82);
    // A stale competing device must fail even with a later wall-clock.
    const stale = await patch(path, base, progress(419, 99, 99_999));
    expect(stale.status).toBe(409);
    const collision = await stale.json() as { conflict: boolean; value: { progress: number } };
    expect(collision.conflict).toBe(true);
    expect(collision.value.progress).toBe(82);
    expect(JSON.parse(hub.files.get(reviewPath(419))!).rating).toBe(7);
    expect(Object.keys((await (await bulk()).json() as { records: Record<string, unknown> }).records)).toHaveLength(840);
  }, 50_000);

  it('never partially bootstraps more than the 950-record safety bound', async () => {
    const hub = privateScaleFixture(476); // 952 personal files, over limit.
    const previous = new Map(hub.files);
    const outcome = await bulk('POST');
    expect(outcome.status).toBe(502);
    expect(hub.commitCount).toBe(0);
    expect(hub.files.has(statePath)).toBe(false);
    expect(hub.files.size).toBe(previous.size);
    expect(hub.files).toEqual(previous);
  }, 20_000);

  it('rejects a new record at v1 capacity without poisoning the readable index', async () => {
    const hub = privateScaleFixture(475);
    expect((await bulk('POST')).status).toBe(200);
    const before = new Map(hub.files);
    const blocked = await patch(progressPath(475), null, progress(475));
    expect(blocked.status).toBe(413);
    expect(hub.commitCount).toBe(1);
    expect(hub.files).toEqual(before);
    const loaded = await bulk();
    expect(loaded.status).toBe(200);
    const state = await loaded.json() as { records: Record<string, { revision: string }> };
    expect(Object.keys(state.records)).toHaveLength(950);
    expect((await patch(progressPath(474), state.records[progressPath(474)].revision,
      progress(474, 82))).status).toBe(200);
    expect((await bulk()).status).toBe(200);
  }, 30_000);

  it('rejects oversized or corrupted materialised snapshots without falling back to old sidecars', async () => {
    const hub = privateScaleFixture(10);
    hub.files.set(statePath, JSON.stringify({
      version: 1, records: { [progressPath(0)]: { value: progress(0), revision: 'not-a-sha' } },
    }));
    const malformed = await bulk();
    expect(malformed.status).toBe(502);
    expect(hub.commitCount).toBe(0);

    hub.files.set(statePath, ' ' + 'x'.repeat(8 * 1024 * 1024));
    const oversize = await bulk('POST');
    expect(oversize.status).toBe(502);
    expect(hub.commitCount).toBe(0);
    expect(hub.files.size).toBe(21);
  }, 20_000);

  it('serialises racing edits so only one writer wins, without losing non-targeted records', async () => {
    const hub = privateScaleFixture(70);
    expect((await bulk('POST')).status).toBe(200);
    const index = await (await bulk()).json() as {
      records: Record<string, { revision: string }>;
    };
    const path = progressPath(17);
    const before = index.records[path].revision;
    const attempts = await Promise.all([
      patch(path, before, progress(17, 60, 100)),
      patch(path, before, progress(17, 91, 900_000)),
    ]);
    expect(attempts.map(x => x.status).sort()).toEqual([200, 409]);
    const winner = JSON.parse(hub.files.get(path)!) as { progress: number };
    expect([60, 91]).toContain(winner.progress);
    const state = JSON.parse(hub.files.get(statePath)!) as {
      records: Record<string, { value: { progress?: number } }>;
    };
    expect(state.records[path].value.progress).toBe(winner.progress);
    expect(Object.keys(state.records)).toHaveLength(140);
    expect(JSON.parse(hub.files.get(reviewPath(17))!).rating).toBe(7);
  }, 20_000);
});
