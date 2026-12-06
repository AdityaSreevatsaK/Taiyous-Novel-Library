/** Read untrusted JSON without buffering an arbitrarily large request. */
export class RequestTooLarge extends Error {}
export async function boundedRequestText(request: Request, limit: number): Promise<string> {
  const length = Number(request.headers.get('Content-Length') || 0);
  if (!Number.isFinite(length) || length < 0 || length > limit) throw new RequestTooLarge('Request exceeds limit');
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  let size = 0, result = '';
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) return result + decoder.decode();
      size += next.value.byteLength;
      if (size > limit) throw new RequestTooLarge('Request exceeds limit');
      result += decoder.decode(next.value, {stream:true});
    }
  } finally {
    try { await reader.cancel(); } catch { /* stream already closed */ }
    reader.releaseLock();
  }
}
