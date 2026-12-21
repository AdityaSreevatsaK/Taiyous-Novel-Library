import { afterEach, describe, expect, it, vi } from 'vitest';
import { discoverHostedOAuthSession, fetchVersionedPersonalState, assertPrivateDataset, blendCloudAndLocal, createCloudSession, fetchCloudEpub, validateDatasetRepo, type CloudSession } from '../src/lib/cloud';
import type { LibraryBook } from '../src/types';

const id = '0123456789abcdef01234567';
const shared: LibraryBook = { id, title: 'Cloud Novel', author: 'Writer', chapterCount: 624,
  originalFileName: 'novel.zip', importedAt: 120, progress: 0, size: 1024 };
const entry = { id, metadata: shared, epubPath: `data/novels/${id}/source.epub`, archivePath: `data/novels/${id}/original.zip` };

describe('private dataset ID validation', () => {
  it('allows a normal username/dataset ID', () => {
    expect(validateDatasetRepo(' reader/taiyous-novels ')).toBe('reader/taiyous-novels');
  });
  it('rejects path traversal, missing names and foreign URL forms', () => {
    expect(() => validateDatasetRepo('../private')).toThrow();
    expect(() => validateDatasetRepo('https://example.com/x')).toThrow();
    expect(() => validateDatasetRepo('username/')).toThrow();
  });
});

describe('merge remote catalogue with local progress', () => {
  it('keeps reading progress and personal tags while importing hosted metadata', () => {
    const saved: LibraryBook = { ...shared, title: 'Old Title', personalTags: ['Favourite'], progress: 25,
      lastCfi: 'epubcfi(/6/4!)', currentChapterNumber: 156 };
    const books = blendCloudAndLocal([entry], [saved]);
    expect(books).toHaveLength(1);
    expect(books[0]).toMatchObject({ title: 'Cloud Novel', personalTags: ['Favourite'],
      progress: 25, currentChapterNumber: 156, cloud: true });
  });
  it('omits unsafe catalogue paths', () => {
    const books = blendCloudAndLocal([{ ...entry, epubPath: '../evil.epub' }], []);
    expect(books).toHaveLength(0);
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('fail-closed cloud repository visibility', () => {
  const session = { accessToken: 'test-only', expiresAt: Date.now() + 60_000, username: 'reader' };
  it('refuses a public dataset before uploading content', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ private: false }) })));
    await expect(assertPrivateDataset('reader/taiyous-novels', session)).rejects.toThrow('NOT PRIVATE');
  });
  it('accepts a private dataset', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ private: true }) })));
    await expect(assertPrivateDataset('reader/taiyous-novels', session)).resolves.toBeUndefined();
  });
});

describe('private dataset credential session', () => {
  it('accepts a scoped Hugging Face token in memory', () => {
    const session = createCloudSession('reader/taiyous-novels', ' hf_ABCDEFGHIJKLMNOP123456 ');
    expect(session.accessToken).toBe('hf_ABCDEFGHIJKLMNOP123456');
    expect(session.expiresAt).toBe(Number.MAX_SAFE_INTEGER);
  });
  it('rejects missing or unexpected tokens', () => {
    expect(() => createCloudSession('reader/taiyous-novels', 'x')).toThrow();
    expect(() => createCloudSession('reader/taiyous-novels', 'Bearer hf_ABCDEF1234567890')).toThrow();
  });
});

describe('private hosted EPUB download safety', () => {
  const oauth: CloudSession = {
    via: 'oauth', accessToken: '', expiresAt: Number.MAX_SAFE_INTEGER, username: 'Hugging Face',
  };
  it('returns a valid streaming EPUB ZIP to the caller for offline caching', async () => {
    const payload = new Uint8Array([80,75,3,4,0,0,0,0,1,2,3,4]);
    const fetcher = vi.fn(async () => new Response(payload, {
      headers: { 'Content-Type': 'application/epub+zip' },
    }));
    vi.stubGlobal('fetch', fetcher);
    const result = await fetchCloudEpub('reader/taiyous-novels', entry, oauth);
    expect(Array.from(new Uint8Array(await result.arrayBuffer()))).toEqual(Array.from(payload));
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('rejects a successful HTTP response containing HTML instead of an EPUB', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Login page</html>', {
      headers: { 'Content-Type': 'text/html' },
    })));
    await expect(fetchCloudEpub('reader/taiyous-novels', entry, oauth))
      .rejects.toThrow(/not a valid EPUB ZIP file/);
  });
  it('rejects EPUB responses exceeding the allowed size before caching', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([80,75,3,4]), {
      headers: { 'Content-Length': String(120 * 1024 * 1024 + 1) },
    })));
    await expect(fetchCloudEpub('reader/taiyous-novels', entry, oauth))
      .rejects.toThrow(/safety limit/);
  });
});


describe('bulk personal reads do not require migration writes', () => {
  const oauth: CloudSession = { via: 'oauth', accessToken: '', expiresAt: Number.MAX_SAFE_INTEGER, username: 'fixture' };
  const records = {
    ['data/personal/progress/' + id + '.json']: { revision: 'a'.repeat(64), value: { progress: 42 } },
    ['data/personal/reviews/' + id + '.json']: { revision: 'b'.repeat(64), value: { rating: 9 } },
    'data/personal/collections.json': { revision: 'c'.repeat(64), value: { collections: [{ name: 'Fixture' }] } },
  };
  for (const materialised of [false, true]) {
    it('returns validated snapshot without POST (materialised=' + materialised + ')', async () => {
      const request = vi.fn(async (_url: string, options?: RequestInit) => {
        if (options?.method && options.method !== 'GET') return new Response(null, { status: 502 });
        return new Response(JSON.stringify({ version: 1, materialised, records }));
      });
      vi.stubGlobal('fetch', request);
      const result = await fetchVersionedPersonalState('reader/private-library', oauth);
      expect(result.materialised).toBe(materialised);
      expect(result.records).toEqual(records);
      expect(request).toHaveBeenCalledTimes(1);
      expect(request.mock.calls[0][1]?.method ?? 'GET').toBe('GET');
    });
  }
  it('assembles a complete legacy inventory at one revision using bounded GETs', async () => {
    const paths = Object.keys(records);
    const revision = 'd'.repeat(40);
    const request = vi.fn(async (url: string) => {
      const query = new URL(url, 'https://example.test').searchParams;
      if (!query.has('revision')) return new Response(JSON.stringify({version:1, mode:'legacy-batches-v1', materialised:false, revision, paths, batchSize:2, reviewDomainsSupported:true}));
      expect(query.get('revision')).toBe(revision);
      const batch = query.getAll('path');
      return new Response(JSON.stringify({version:1, materialised:false, revision,
        records:Object.fromEntries(batch.map(path => [path, records[path as keyof typeof records]]))}));
    });
    vi.stubGlobal('fetch', request);
    expect((await fetchVersionedPersonalState('reader/private-library', oauth)).records).toEqual(records);
    expect(request).toHaveBeenCalledTimes(3);
  });
  it('uses one authenticated revision check for unchanged state and only fetches changed legacy records', async () => {
    const paths = Object.keys(records);
    const rev1 = 'd'.repeat(40), rev2 = 'e'.repeat(40);
    let revision = rev1;
    let current: Record<string, {revision:string; value:unknown}> = { ...records };
    let fileVersions: Record<string, string> = Object.fromEntries(paths.map((path, i) => [path, String(i + 1).repeat(40)]));
    const request = vi.fn(async (url: string) => {
      const query = new URL(url, 'https://example.test').searchParams;
      if (!query.has('revision')) {
        if (query.get('knownRevision') === revision) return new Response(JSON.stringify({version:1, mode:'unchanged-v1', revision}));
        return new Response(JSON.stringify({version:1, mode:'legacy-batches-v1', materialised:false, revision,
          paths:Object.keys(current), fileVersions, batchSize:2, reviewDomainsSupported:true}));
      }
      expect(query.get('revision')).toBe(revision);
      const batch = query.getAll('path');
      return new Response(JSON.stringify({version:1, materialised:false, revision,
        records:Object.fromEntries(batch.map(path => [path,current[path]]))}));
    });
    vi.stubGlobal('fetch', request);
    const initial = await fetchVersionedPersonalState('reader/private-library', oauth);
    expect(request).toHaveBeenCalledTimes(3);
    request.mockClear();
    const unchanged = await fetchVersionedPersonalState('reader/private-library', oauth, initial);
    expect(unchanged).toBe(initial);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toContain('knownRevision=' + rev1);
    revision = rev2;
    current = { ...current, [paths[0]]: {revision:'f'.repeat(64), value:{progress:67}} };
    delete current[paths[2]];
    fileVersions = {...fileVersions, [paths[0]]:'9'.repeat(40)};
    delete fileVersions[paths[2]];
    request.mockClear();
    const changed = await fetchVersionedPersonalState('reader/private-library', oauth, initial);
    expect(request).toHaveBeenCalledTimes(2);
    expect(new URL(request.mock.calls[1][0], 'https://example.test').searchParams.getAll('path')).toEqual([paths[0]]);
    expect(changed.records).toEqual(current);
    expect(changed.datasetRevision).toBe(rev2);
    // An inventory with unknown blob metadata must re-read rather than trust old data.
    revision = 'f'.repeat(40);
    fileVersions = {};
    request.mockClear();
    const safeFallback = await fetchVersionedPersonalState('reader/private-library', oauth, changed);
    expect(request).toHaveBeenCalledTimes(2);
    expect(safeFallback.records).toEqual(current);
  });
  it('rejects unexpected unchanged responses without a matching cached snapshot', async () => {
    const revision = 'd'.repeat(40);
    const request = vi.fn(async () => new Response(JSON.stringify({version:1, mode:'unchanged-v1', revision})));
    vi.stubGlobal('fetch', request);
    await expect(fetchVersionedPersonalState('reader/private-library', oauth)).rejects.toThrow('Unexpected unchanged');
    await expect(fetchVersionedPersonalState('reader/private-library', oauth, {
      materialised:false, records, datasetRevision:'e'.repeat(40),
    })).rejects.toThrow('Unexpected unchanged');
  });
  it('conditionally reuses indexed state but fetches it when the revision changes', async () => {
    const first = 'd'.repeat(40), second = 'e'.repeat(40);
    const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({version:1, materialised:true, revision:first, records})))
      .mockResolvedValueOnce(new Response(JSON.stringify({version:1, mode:'unchanged-v1', revision:first})))
      .mockResolvedValueOnce(new Response(JSON.stringify({version:1, materialised:true, revision:second, records})));
    vi.stubGlobal('fetch', request);
    const initial = await fetchVersionedPersonalState('reader/private-library', oauth);
    expect((await fetchVersionedPersonalState('reader/private-library', oauth, initial))).toBe(initial);
    expect((await fetchVersionedPersonalState('reader/private-library', oauth, initial)).datasetRevision).toBe(second);
    expect(request).toHaveBeenCalledTimes(3);
  });
  it('rejects incomplete batches rather than interpreting absent records as deleted', async () => {
    const revision = 'd'.repeat(40);
    const request = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('revision=')
      ? {version:1, materialised:false, revision, records:{}}
      : {version:1, mode:'legacy-batches-v1', materialised:false, revision, paths:Object.keys(records), batchSize:10})));
    vi.stubGlobal('fetch', request);
    await expect(fetchVersionedPersonalState('reader/private-library', oauth)).rejects.toThrow('Incomplete personal-state batch');
    expect(request).toHaveBeenCalledTimes(2);
  });
  it('still fails closed on an invalid snapshot without writing', async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({version: 1, materialised: false, records: {'bad-path': {value: {}, revision: 'a'.repeat(64)}}})));
    vi.stubGlobal('fetch', request);
    await expect(fetchVersionedPersonalState('reader/private-library', oauth)).rejects.toThrow('Invalid bulk personal record');
    expect(request).toHaveBeenCalledTimes(1);
  });
});


describe('strict production session discovery', () => {
  it('distinguishes sign-in required from server failures', async () => {
    vi.stubGlobal('navigator', {online: true, onLine: true});
    const request = vi.fn().mockResolvedValueOnce(new Response(null, {status:401}))
      .mockResolvedValueOnce(new Response(null, {status:502}))
      .mockResolvedValueOnce(new Response(JSON.stringify({connected:false}), {headers:{'content-type':'application/json'}}))
      .mockResolvedValueOnce(new Response(JSON.stringify({connected:true,repo:'reader/private-library'}), {headers:{'content-type':'application/json'}}));
    vi.stubGlobal('fetch', request);
    await expect(discoverHostedOAuthSession(true)).resolves.toBeNull();
    await expect(discoverHostedOAuthSession(true)).rejects.toThrow('502');
    await expect(discoverHostedOAuthSession(true)).rejects.toThrow('invalid response');
    await expect(discoverHostedOAuthSession(true)).resolves.toMatchObject({repo:'reader/private-library',session:{via:'oauth'}});
  });
});

 it('preserves only allowlisted diagnostic fields on an unconfirmed personal write', async () => {
  const {writeRevisionedPersonal,safePersonalSyncFailure}=await import('../src/lib/cloud');
  const session={via:'oauth'} as CloudSession;
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({error:'Write failed',code:'HF_WRITE_UNCONFIRMED',phase:'commit',upstreamStatus:503,private:'secret fixture'}),{status:502})));
  try { await writeRevisionedPersonal('reader/private',session,'data/personal/collections.json',{},null,x=>x); throw new Error('Expected failure'); }
  catch(error){expect(safePersonalSyncFailure(error)).toBe('HF_WRITE_UNCONFIRMED, HTTP 502, commit, upstream 503');}
});
