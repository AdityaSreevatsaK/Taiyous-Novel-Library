import { datasetRevision, pinnedFile, validDocument } from './personal';
import { decodeV2Shard, parseV2Manifest, MAX_MANIFEST_BYTES, V2_MANIFEST_PATH } from './personal-v2-codec';

type Json = (value: unknown, status?: number) => Response;
const REVISION = /^[0-9a-f]{40}$/;

/** Read at most the advertised byte budget, even with absent/false
 * Content-Length. Do not assemble the entire catalogue in a Worker. */
export async function boundedText(response: Response, limit: number): Promise<string> {
  if (!response.ok || !response.body) throw Error('Missing personal-state file');
  const length = Number(response.headers.get('Content-Length') || 0);
  if (!Number.isFinite(length) || length < 0 || length > limit) throw Error('Personal-state file too large');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > limit) throw Error('Personal-state file too large');
      text += decoder.decode(next.value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    try { await reader.cancel(); } catch { /* provider stream already closed */ }
    reader.releaseLock();
  }
}

/** Owner-authenticated, read-only v2 verification route. Never falls back to
 * v1 or creates an index. V1 remains authoritative; this preview is not a
 * migration trigger. One manifest or one bounded shard per browser request.
 * A dataset revision change requires restarting the preview. */
export async function personalV2PreviewRequest(
  request: Request, repo: string, token: string, json: Json,
): Promise<Response> {
  if (request.method !== 'GET') return json({ error: 'Read-only personal-state preview' }, 405);
  const url = new URL(request.url);
  const revision = url.searchParams.get('revision');
  const shard = url.searchParams.get('shard');
  if ((revision !== null && !REVISION.test(revision)) ||
      (shard !== null && (!revision || shard.length > 100))) {
    return json({ error: 'Invalid preview request' }, 400);
  }
  try {
    const sha = await datasetRevision(repo, token);
    if (revision !== null && revision !== sha) {
      return json({ error: 'Dataset changed; restart personal-state verification' }, 409);
    }
    const manifestFile = await pinnedFile(repo, token, sha, V2_MANIFEST_PATH);
    if (manifestFile.status === 404) return json({ error: 'No staged v2 personal-state manifest' }, 404);
    const manifest = parseV2Manifest(await boundedText(manifestFile, MAX_MANIFEST_BYTES));
    if (shard === null) return json({ preview: true, revision: sha, manifest });
    // Never pass an untrusted request path to the provider; use only the
    // descriptor from the fully validated manifest.
    const descriptor = manifest.shards.find(item => item.path === shard);
    if (!descriptor) return json({ error: 'Unknown personal-state shard' }, 400);
    const file = await pinnedFile(repo, token, sha, descriptor.path);
    const records = await decodeV2Shard(descriptor, await boundedText(file, descriptor.bytes), validDocument);
    return json({ preview: true, revision: sha, shard: descriptor.path, records });
  } catch {
    return json({ error: 'Personal-state preview could not be verified' }, 502);
  }
}
