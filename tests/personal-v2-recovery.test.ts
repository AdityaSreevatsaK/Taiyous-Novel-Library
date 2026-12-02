import { afterEach, describe, expect, it, vi } from 'vitest';
import { commit } from '@huggingface/hub';
import { planV2Recovery, stageDisposableV2 } from '../scripts/personal-v2-recovery';
import { decodeV2, V2_MANIFEST_PATH } from '../functions/_lib/personal-v2-codec';
import { validDocument } from '../functions/_lib/personal';

vi.mock('@huggingface/hub', () => ({ commit: vi.fn() }));
const repo = 'synthetic/taiyou-disposable-sync-1234567890';
const initial = 'a'.repeat(40);
const id = (n: number) => n.toString(16).padStart(24,'0');
const pathAt = (n: number) => 'data/personal/progress/' + id(n) + '.json';
function fixture(count: number) {
  const files = new Map<string,string>();
  for (let i=0; i<count; i++) files.set(pathAt(i), JSON.stringify({ version: 1, bookId: id(i), progress: 15,
    currentChapter: null, currentChapterIndex: null, currentChapterNumber: null,
    lastCfi: null, lastOpenedAt: null, updatedAt: 100 }));
  let sha = initial, race = false, publicRepo = false, badLink = false, omit = false;
  let active = 0, max = 0, pages = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === '/api/datasets/' + repo) return Response.json({ private: !publicRepo, sha });
    if (url.pathname === '/api/datasets/' + repo + '/tree/' + sha + '/data/personal') {
      pages++;
      const keys = [...files.keys()].sort();
      const offset = Number(url.searchParams.get('cursor') || 0);
      const rows = keys.slice(offset, offset+275).map(path => ({ type:'file',path }));
      const headers = new Headers();
      if (offset+275 < keys.length) {
        url.searchParams.set('cursor',String(offset+275));
        headers.set('Link','<' + (badLink ? 'https://unsafe.example/' : url.href) + '>; rel="next"');
      }
      return Response.json(rows,{headers});
    }
    const prefix = '/datasets/' + repo + '/resolve/' + sha + '/';
    if (!url.pathname.startsWith(prefix)) throw Error('Unpinned request');
    const path = url.pathname.slice(prefix.length);
    if (!files.has(path) || (omit && path === pathAt(1))) return new Response(null,{status:404});
    active++; max = Math.max(max,active);
    await Promise.resolve(); await Promise.resolve();
    active--;
    return new Response(files.get(path));
  }));
  vi.mocked(commit).mockImplementation(async args => {
    if (race || args.parentCommit !== sha) throw Error('409 parent conflict');
    for (const op of args.operations) {
      if (op.operation !== 'addOrUpdate' || !op.path.startsWith('data/personal/v2/')) throw Error('Unsafe write');
      files.set(op.path, await (op.content as Blob).text());
    }
    sha = 'b'.repeat(40);
    return undefined as never;
  });
  return {files,get pages(){return pages},get max(){return max},race:()=>{race=true},public:()=>{publicRepo=true},badLink:()=>{badLink=true},omit:()=>{omit=true}};
}
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks()});
describe('offline-worker-independent v2 recovery and disposable staging',()=>{
  it('recovers 5,000 sidecars with bounded concurrency and exact source revisions',async()=>{
    const f=fixture(5000);
    const original=new Map(f.files);
    const plan=await planV2Recovery(repo,'synthetic');
    expect(plan.recordCount).toBe(5000);
    expect(plan.sourceRevision).toBe(initial);
    expect(f.pages).toBeGreaterThan(1);
    expect(f.max).toBeLessThanOrEqual(8);
    expect(f.max).toBeGreaterThan(1);
    expect(f.files).toEqual(original);
    expect(commit).not.toHaveBeenCalled();
    const decoded=await decodeV2(plan.files,validDocument);
    expect(Object.keys(decoded)).toHaveLength(5000);
    const staged=await stageDisposableV2(repo,'synthetic');
    expect(staged.recordCount).toBe(5000);
    expect(f.files.has(V2_MANIFEST_PATH)).toBe(true);
    for(const [path,raw] of original) expect(f.files.get(path)).toBe(raw);
    expect(commit).toHaveBeenCalledTimes(1);
    await expect(stageDisposableV2(repo,'synthetic')).rejects.toThrow();
    expect(commit).toHaveBeenCalledTimes(1);
  },60_000);
  it('fails closed for stale legacy index, missing sidecar, unsafe cursor and public repo',async()=>{
    let f=fixture(5);
    f.files.set('data/personal/state.json',JSON.stringify({version:1,records:{}}));
    await expect(stageDisposableV2(repo,'synthetic')).rejects.toThrow(/inventory/);
    f=fixture(5);f.omit();
    await expect(stageDisposableV2(repo,'synthetic')).rejects.toThrow();
    f=fixture(300);f.badLink();
    await expect(stageDisposableV2(repo,'synthetic')).rejects.toThrow(/continuation/);
    f=fixture(1);f.public();
    await expect(stageDisposableV2(repo,'synthetic')).rejects.toThrow();
    expect(commit).not.toHaveBeenCalled();
  });
  it('preserves all source files on a competing provider commit and rejects production writes',async()=>{
    const f=fixture(5);const original=new Map(f.files);f.race();
    await expect(stageDisposableV2(repo,'synthetic')).rejects.toThrow(/parent conflict/);
    expect(f.files).toEqual(original);
    const calls=vi.mocked(commit).mock.calls.length;
    await expect(stageDisposableV2('AdityaSreevatsaK/Taiyous-Novels','synthetic')).rejects.toThrow(/disposable/);
    expect(commit).toHaveBeenCalledTimes(calls);
  });
});
