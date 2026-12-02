import { describe,expect,it } from 'vitest';
import { encodeV2,decodeV2,V2_MANIFEST_PATH,type IndexedRecord } from '../functions/_lib/personal-v2-codec';
import { planV2Patch } from '../functions/_lib/personal-v2-write';
import { validDocument } from '../functions/_lib/personal';
import { reviewDomainSnapshots } from '../functions/_lib/personal-review-domains';

const id=(n:number)=>n.toString(16).padStart(24,'0');
const path=(domain:string,n:number)=>'data/personal/'+domain+'/'+id(n)+'.json';
const rev='a'.repeat(64);
const progress=(n:number,p=25)=>({version:1,bookId:id(n),progress:p,currentChapter:null,currentChapterIndex:null,currentChapterNumber:null,lastCfi:null,lastOpenedAt:null,updatedAt:100});
const review=(n:number)=>({version:1,bookId:id(n),rating:7,comments:'Synthetic',personalTags:['Old'],userDescription:'Original',shelfStatus:'trying',updatedAt:100});
function fixture(count:number){
  const records:Record<string,IndexedRecord>={};
  for(let n=0;n<count;n++){
    records[path('progress',n)]={revision:rev,value:progress(n)};
    records[path('reviews',n)]={revision:rev,value:review(n)};
  }
  return records;
}
const read=(files:Map<string,string>,calls:string[])=>async(p:string,limit:number)=>{
  calls.push(p);const raw=files.get(p);if(raw===undefined||new TextEncoder().encode(raw).byteLength>limit)throw Error('Missing/oversized shard');return raw;
};
function apply(files:Map<string,string>,updates:Map<string,string>){return new Map([...files,...updates])}
describe('selective v2 CAS planning',()=>{
  it('updates one record in a 5,000-book index without reading unrelated buckets',async()=>{
    const records=fixture(5000);
    const files=await encodeV2(records,validDocument);
    const calls:string[]=[];
    const p=path('progress',4999);
    const patch=await planV2Patch(files.get(V2_MANIFEST_PATH)!,p,{kind:'record',baseRevision:rev,value:progress(4999,91)},read(files,calls),validDocument);
    if(patch.status!=='saved')throw Error('Expected write');
    expect(calls.length).toBeGreaterThan(0);expect(calls.length).toBeLessThan(4);
    expect(calls.every(p=>p.includes('/progress/7/'))).toBe(true);
    expect([...patch.files.keys()].every(p=>p===V2_MANIFEST_PATH||p.includes('/progress/7/'))).toBe(true);
    const combined=apply(files,patch.files);
    const decoded=await decodeV2(combined,validDocument);
    expect(decoded).toEqual({...records,[p]:patch.next});
    expect((await planV2Patch(combined.get(V2_MANIFEST_PATH)!,p,{kind:'record',baseRevision:rev,value:progress(4999,92)},read(combined,[]),validDocument)).status).toBe('conflict');
    expect((await planV2Patch(combined.get(V2_MANIFEST_PATH)!,p,{kind:'record',baseRevision:rev,value:progress(4999,91)},read(combined,[]),validDocument)).status).toBe('unchanged');
  },30000);
  it('merges disjoint review domains and rejects conflicting edits without writing',async()=>{
    let files=await encodeV2(fixture(2),validDocument);
    const p=path('reviews',1);
    const base=await reviewDomainSnapshots(review(1));
    const rate=await planV2Patch(files.get(V2_MANIFEST_PATH)!,p,{kind:'review-domains',updatedAt:200,patches:[{domain:'rating',baseRevision:base.rating.revision,value:9}]},read(files,[]),validDocument);
    if(rate.status!=='saved')throw Error('Expected rating write');files=apply(files,rate.files);
    const tag=await planV2Patch(files.get(V2_MANIFEST_PATH)!,p,{kind:'review-domains',updatedAt:300,patches:[{domain:'personalTags',baseRevision:base.personalTags.revision,value:['New']}]},read(files,[]),validDocument);
    if(tag.status!=='saved')throw Error('Expected tags write');files=apply(files,tag.files);
    expect(tag.next.value).toMatchObject({rating:9,personalTags:['New'],userDescription:'Original',shelfStatus:'trying'});
    const stale=await planV2Patch(files.get(V2_MANIFEST_PATH)!,p,{kind:'review-domains',updatedAt:400,patches:[{domain:'rating',baseRevision:base.rating.revision,value:10}]},read(files,[]),validDocument);
    expect(stale.status).toBe('conflict');
  });
  it('adds a record without materialising a v1 aggregate; corrupt shards fail closed',async()=>{
    const files=await encodeV2(fixture(2),validDocument);
    const p=path('progress',100);
    const patch=await planV2Patch(files.get(V2_MANIFEST_PATH)!,p,{kind:'record',baseRevision:null,value:progress(100)},read(files,[]),validDocument);
    if(patch.status!=='saved')throw Error('Expected new record');
    expect(Object.keys(await decodeV2(apply(files,patch.files),validDocument))).toHaveLength(5);
    const broken=new Map(files);const key=[...files.keys()].find(p=>p.includes('/progress/1/'))!;broken.set(key,broken.get(key)!+' ');
    await expect(planV2Patch(broken.get(V2_MANIFEST_PATH)!,path('progress',1),{kind:'record',baseRevision:rev,value:progress(1,50)},read(broken,[]),validDocument)).rejects.toThrow();
  });
});
