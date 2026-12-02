import { describe, expect, it } from 'vitest';
import { stageDisposableV2 } from '../scripts/personal-v2-recovery';
import { personalV2PreviewRequest } from '../functions/_lib/personal-v2-gateway';
import { datasetRevision, pinnedFile } from '../functions/_lib/personal';
const repo = process.env.HF_REAL_TEST_REPO ?? '';
const token = process.env.HF_DISPOSABLE_TEST_TOKEN ?? '';
const safe = /\/taiyou-disposable-sync-[a-f0-9]{10}$/.test(repo) && token.startsWith('hf_');
const paths = ['data/personal/progress/'+'a'.repeat(24)+'.json','data/personal/reviews/'+'a'.repeat(24)+'.json','data/personal/collections.json','data/personal/state.json'];
const json = (value: unknown, status = 200) => Response.json(value,{status});
const preview = (query='') => personalV2PreviewRequest(new Request('https://isolated.example.test/api/library?action=personal-v2-preview'+query),repo,token,json);
describe.skipIf(!safe)('real disposable HF v2 recovery',()=>{
  it('stages and reads back complete shards without changing legacy data',async()=>{
    const source=await datasetRevision(repo,token);
    const originals=await Promise.all(paths.map(async p=>{const r=await pinnedFile(repo,token,source,p);expect(r.ok).toBe(true);return r.text()}));
    const staged=await stageDisposableV2(repo,token);
    expect(staged.recordCount).toBe(3);
    for (const [i,p] of paths.entries()) expect(await (await pinnedFile(repo,token,staged.revision,p)).text()).toBe(originals[i]);
    const manifestResponse=await preview();expect(manifestResponse.status).toBe(200);
    const body=await manifestResponse.json() as {revision:string;manifest:{count:number;shards:{path:string}[]}};
    expect(body.revision).toBe(staged.revision);expect(body.manifest.count).toBe(3);
    const records:Record<string,{value:unknown}>={};
    for(const item of body.manifest.shards){
      const page=await preview('&revision='+body.revision+'&shard='+encodeURIComponent(item.path));expect(page.status).toBe(200);
      Object.assign(records,(await page.json() as {records:Record<string,{value:unknown}>}).records);
    }
    for(const [i,path] of paths.slice(0,3).entries())expect(records[path].value).toEqual(JSON.parse(originals[i]));
  },120_000);
});
