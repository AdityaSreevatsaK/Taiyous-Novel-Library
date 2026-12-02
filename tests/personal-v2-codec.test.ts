import { describe, expect, it } from 'vitest';
import { decodeV2, encodeV2, V2_MANIFEST_PATH, V2_MAX_SHARD_BYTES, V2_MAX_SHARD_RECORDS, type IndexedRecord } from '../functions/_lib/personal-v2-codec';

const id = (n: number) => n.toString(16).padStart(24, '0');
const path = (domain: string, n: number) => 'data/personal/' + domain + '/' + id(n) + '.json';
const rev = 'a'.repeat(64);
const validate = (p: string, v: unknown) => !!v && typeof v === 'object' &&
  (p.endsWith('/collections.json') || (v as { bookId?: string }).bookId === p.split('/').at(-1)?.slice(0, 24));
function fixture(count: number) {
  const records: Record<string, IndexedRecord> = {};
  for (let n = 0; n < count; n++) {
    records[path('progress', n)] = { revision: rev, value: { version: 1, bookId: id(n), progress: n % 100, lastCfi: null } };
    records[path('reviews', n)] = { revision: rev, value: { version: 1, bookId: id(n), rating: 7, comments: 'Synthetic ' + n, personalTags: ['test'], userDescription: '😀' } };
  }
  records['data/personal/collections.json'] = { revision: rev, value: { version: 1, collections: [] } };
  return records;
}

describe('non-writing v2 personal-state codec', () => {
  it.each([500, 1000, 5000])('round-trips %i books with bounded deterministic shards', async count => {
    const records = fixture(count);
    const files = await encodeV2(records, validate);
    const manifest = JSON.parse(files.get(V2_MANIFEST_PATH)!);
    expect(manifest.count).toBe(count * 2 + 1);
    expect(manifest.shards.length).toBeGreaterThan(1);
    for (const shard of manifest.shards) {
      expect(shard.count).toBeLessThanOrEqual(V2_MAX_SHARD_RECORDS);
      expect(shard.bytes).toBeLessThanOrEqual(V2_MAX_SHARD_BYTES);
    }
    expect(await decodeV2(files, validate)).toEqual(records);
    expect(await encodeV2(Object.fromEntries(Object.entries(records).reverse()), validate)).toEqual(files);
  }, 30_000);
  it('splits a skewed bucket on encoded UTF-8 bytes, not only record count', async () => {
    const records: Record<string, IndexedRecord> = {};
    for (let n = 0; n < 40; n++) {
      const key = path('reviews', n * 16);
      records[key] = { revision: rev, value: { bookId: id(n * 16), comments: '😀'.repeat(10_000) } };
    }
    const files = await encodeV2(records, validate);
    const manifest = JSON.parse(files.get(V2_MANIFEST_PATH)!);
    expect(manifest.shards.length).toBeGreaterThan(1);
    expect(manifest.shards.every((s: { bytes: number }) => s.bytes <= V2_MAX_SHARD_BYTES)).toBe(true);
    expect(await decodeV2(files, validate)).toEqual(records);
  });
  it('fails closed on missing, corrupted or unexpected shards and invalid records', async () => {
    const files = await encodeV2(fixture(20), validate);
    const key = [...files.keys()].find(p => p !== V2_MANIFEST_PATH)!;
    const missing = new Map(files); missing.delete(key);
    await expect(decodeV2(missing, validate)).rejects.toThrow();
    const corrupt = new Map(files); corrupt.set(key, files.get(key)!.replace('Synthetic', 'Corrupted') + ' ');
    await expect(decodeV2(corrupt, validate)).rejects.toThrow();
    const extra = new Map(files); extra.set('unexpected', '{}');
    await expect(decodeV2(extra, validate)).rejects.toThrow();
    const wrong = fixture(1); wrong[path('reviews', 0)].revision = 'bad';
    await expect(encodeV2(wrong, validate)).rejects.toThrow();
    await expect(decodeV2(files, () => false)).rejects.toThrow();
  });
  it('preserves empty snapshots and rejects a single record larger than a shard', async () => {
    expect(await decodeV2(await encodeV2({}, validate), validate)).toEqual({});
    const key = path('reviews', 0);
    await expect(encodeV2({ [key]: { revision: rev, value: { bookId: id(0), comments: 'x'.repeat(V2_MAX_SHARD_BYTES) } } }, validate)).rejects.toThrow();
  });
});
