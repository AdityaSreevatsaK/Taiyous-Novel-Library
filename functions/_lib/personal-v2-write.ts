import { decodeV2Shard, encodeV2, parseV2Manifest, v2Bucket, V2_MANIFEST_PATH, type IndexedRecord, type Manifest, type RecordValidator } from './personal-v2-codec';
import { applyReviewDomainPatch, type DomainPatch } from './personal-review-domains';
import { validEpubPosition, validPreviousEpubPosition } from '../../src/lib/epub-position';

const ROOT = 'data/personal/v2/';
const HASH = /^[0-9a-f]{64}$/;
const MAX_BUCKET_PAGES = 16;
const MAX_BUCKET_BYTES = 8 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 640 * 1024;
const encoder = new TextEncoder();
const size = (raw: string) => encoder.encode(raw).byteLength;
export type V2Edit =
  | { kind: 'record'; baseRevision: string | null; value: unknown }
  | { kind: 'review-domains'; patches: readonly DomainPatch[]; updatedAt: number };
export type V2PatchPlan =
  | { status: 'conflict' | 'unchanged'; current: IndexedRecord }
  | { status: 'saved'; current: IndexedRecord; next: IndexedRecord; sidecar: string; files: Map<string,string> };
async function hash(raw: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(raw)))]
    .map(n=>n.toString(16).padStart(2,'0')).join('');
}

/** Read and verify only the requested domain/hash bucket. Repartition that
 * bucket, preserve all other descriptors and publish sidecar+shards+manifest
 * as one parent-checked commit in the caller. No dataset writes here. */
export async function planV2Patch(
  manifestRaw: string, path: string, edit: V2Edit, readShard: (path:string, maxBytes:number)=>Promise<string>,
  validate: RecordValidator,
): Promise<V2PatchPlan> {
  if (!/^data\/personal\/(?:collections\.json|(?:progress|reviews)\/[0-9a-f]{24}\.json)$/.test(path)) throw Error('Invalid personal record path');
  const manifest = parseV2Manifest(manifestRaw);
  const prefix = ROOT + v2Bucket(path) + '/';
  const descriptors = manifest.shards.filter(item=>item.path.startsWith(prefix));
  if (descriptors.length > MAX_BUCKET_PAGES || descriptors.reduce((n,d)=>n+d.bytes,0) > MAX_BUCKET_BYTES) throw Error('Personal-state bucket exceeds write budget');
  const records: Record<string,IndexedRecord> = Object.create(null);
  for (const descriptor of descriptors) {
    const page = await decodeV2Shard(descriptor,await readShard(descriptor.path,descriptor.bytes),validate);
    for(const [key,entry] of Object.entries(page)){
      if(Object.hasOwn(records,key)) throw Error('Duplicate personal-state record in bucket');
      records[key]=entry;
    }
  }
  const current=records[path] ?? {value:null,revision:null};
  let value: unknown;
  if(edit.kind==='review-domains'){
    if(!path.includes('/reviews/') || !current.value) return {status:'conflict',current};
    const result=await applyReviewDomainPatch(current.value as Record<string,unknown>,edit.patches,edit.updatedAt);
    if(!result.saved) return {status:'conflict',current};
    if(JSON.stringify(result.value)===JSON.stringify(current.value)) return {status:'unchanged',current};
    value=result.value;
  }else{
    if(!(edit.baseRevision===null || (typeof edit.baseRevision==='string' && HASH.test(edit.baseRevision)))) throw Error('Invalid base revision');
    if(!validate(path,edit.value)) throw Error('Invalid private document');
    value=edit.value;
    if(current.value && value && typeof value==='object'){
      const prior=current.value as Record<string,unknown>;
      const incoming=value as Record<string,unknown>;
      if(path.includes('/reviews/')){
        value={...incoming,...Object.fromEntries(['personalTags','userDescription','shelfStatus']
          .filter(field=>incoming[field]===undefined && prior[field]!==undefined).map(field=>[field,prior[field]]))};
      }else if(path.includes('/progress/') && incoming.epubPosition===undefined && incoming.previousEpubPosition===undefined &&
          !(incoming.progress===0 && incoming.lastCfi===null && incoming.currentChapter===null)){
        const edition=prior.epubPosition as {sha256?:unknown}|undefined|null;
        const previous=edition && validEpubPosition(edition) && typeof prior.lastCfi==='string'
          ? {sha256:edition.sha256,cfi:prior.lastCfi}:prior.previousEpubPosition;
        if(previous && validPreviousEpubPosition(previous)) value={...incoming,previousEpubPosition:previous};
      }
    }
  }
  if(!validate(path,value))throw Error('Invalid private document');
  const sidecar=JSON.stringify(value,null,2)+'\n';
  if(size(sidecar)>MAX_DOCUMENT_BYTES)throw Error('Personal document exceeds write budget');
  const revision=await hash(sidecar);
  if(current.revision===revision)return {status:'unchanged',current};
  if(edit.kind==='record' && current.revision!==edit.baseRevision)return {status:'conflict',current};
  const next={value,revision};
  records[path]=next;
  const changed=await encodeV2(records,validate);
  const bucketManifest=parseV2Manifest(changed.get(V2_MANIFEST_PATH)!);
  if(bucketManifest.shards.length>MAX_BUCKET_PAGES || bucketManifest.shards.reduce((n,d)=>n+d.bytes,0)>MAX_BUCKET_BYTES)throw Error('Updated bucket exceeds write budget');
  const combined: Manifest={
    version:2,count:manifest.count+(current.revision===null?1:0),
    shards:[...manifest.shards.filter(item=>!item.path.startsWith(prefix)),...bucketManifest.shards]
      .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0),
  };
  const raw=JSON.stringify(combined)+'\n';
  parseV2Manifest(raw);
  changed.set(V2_MANIFEST_PATH,raw);
  return {status:'saved',current,next,sidecar,files:changed};
}
