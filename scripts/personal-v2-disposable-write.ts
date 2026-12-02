/** Disposable-only end-to-end CAS adapter. V1 remains authoritative in the
 * application; this helper is never exposed as a production API. */
import { commit } from '@huggingface/hub';
import { isDeepStrictEqual } from 'node:util';
import { datasetRevision,pinnedFile,validDocument } from '../functions/_lib/personal';
import { boundedText } from '../functions/_lib/personal-v2-gateway';
import { MAX_MANIFEST_BYTES,V2_MANIFEST_PATH } from '../functions/_lib/personal-v2-codec';
import { planV2Patch,type V2Edit } from '../functions/_lib/personal-v2-write';

const INDEX='data/personal/state.json';
const size=(s:string)=>new TextEncoder().encode(s).byteLength;
async function hash(raw:string){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export async function patchDisposableV2(repo:string,token:string,expectedDatasetRevision:string,path:string,edit:V2Edit){
  if(!/^[a-zA-Z0-9_.-]+\/taiyou-disposable-sync-[a-f0-9]{10}$/.test(repo))throw Error('Only disposable datasets can be patched');
  const sha=await datasetRevision(repo,token);
  if(sha!==expectedDatasetRevision)throw Error('Dataset changed; reload staged state');
  const read=async(p:string,limit:number)=>boundedText(await pinnedFile(repo,token,sha,p),limit);
  const plan=await planV2Patch(await read(V2_MANIFEST_PATH,MAX_MANIFEST_BYTES),path,edit,read,validDocument);
  // Refuse stale staged indexes, including before returning an idempotent
  // acknowledgement. Compare the original sidecar's actual byte revision.
  const original=await pinnedFile(repo,token,sha,path);
  if(plan.current.revision===null){
    if(original.status!==404)throw Error('Staged state disagrees with original sidecar');
  }else if(await hash(await boundedText(original,640*1024))!==plan.current.revision)throw Error('Staged state disagrees with original sidecar');
  if(plan.status!=='saved')return {status:plan.status,revision:sha};
  const operations=new Map(plan.files);
  operations.set(path,plan.sidecar);
  // On small legacy fixtures, keep the v1 aggregate in the same CAS commit.
  // Large disposable fixtures without a v1 index never create one.
  const legacy=await pinnedFile(repo,token,sha,INDEX);
  if(legacy.status!==404){
    const raw=await boundedText(legacy,8*1024*1024);
    const index=JSON.parse(raw) as {version:number;records:Record<string,{value:unknown;revision:string|null}>};
    if(index.version!==1 || !index.records || typeof index.records!=='object' || Array.isArray(index.records))throw Error('Invalid legacy index');
    const old=index.records[path]??{value:null,revision:null};
    if(old.revision!==plan.current.revision || !isDeepStrictEqual(old.value,plan.current.value))throw Error('Legacy index disagrees with staged state');
    index.records[path]=plan.next;
    const updated=JSON.stringify(index)+'\n';
    if(Object.keys(index.records).length>950 || size(updated)>8*1024*1024)throw Error('Legacy compatibility ceiling; stage a clean v2 fixture instead');
    operations.set(INDEX,updated);
  }
  await commit({repo:{type:'dataset',name:repo},accessToken:token,parentCommit:sha,title:'Disposable selective v2 CAS',
    operations:[...operations].map(([p,raw])=>({operation:'addOrUpdate' as const,path:p,content:new Blob([raw],{type:'application/json'})}))});
  const revision=await datasetRevision(repo,token);
  if(revision===sha)throw Error('Commit did not advance revision');
  for(const [p,raw] of operations)if(await boundedText(await pinnedFile(repo,token,revision,p),size(raw))!==raw)throw Error('Committed personal state did not verify');
  return {status:'saved' as const,revision,recordRevision:plan.next.revision};
}
