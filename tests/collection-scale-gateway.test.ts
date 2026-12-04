import { describe, expect, it } from 'vitest';
import { validDocument } from '../functions/_lib/personal';
import { assertCollectionsWritable, mergeCollections, validateCollections, type BookCollection } from '../src/lib/collections';

const base: BookCollection = { id: 'collection_12345', name: 'Harry Potter', bookIds: ['aaaaaaaaaaaaaaaaaaaaaaaa'], updatedAt: 100 };

describe('large collection compatibility', () => {
  const ids = Array.from({ length: 5001 }, (_, i) => i.toString(16).padStart(24, '0'));
  it('preserves all 5,000 distinct members in browser and gateway', () => {
    const collection = { ...base, bookIds: ids.slice(0, 5000) };
    const doc = { version: 1, collections: [collection] };
    expect(validateCollections(doc)[0].bookIds).toEqual(collection.bookIds);
    expect(validDocument('data/personal/collections.json', doc)).toBe(true);
    expect(() => assertCollectionsWritable([collection])).not.toThrow();
    expect(mergeCollections([base], [{ ...collection, updatedAt: 101 }])[0].bookIds).toEqual(collection.bookIds);
  });
  it('rejects over-limit members and aggregate bytes without truncation', () => {
    const doc = { version: 1, collections: [{ ...base, bookIds: ids }] };
    expect(() => validateCollections(doc)).toThrow();
    expect(validDocument('data/personal/collections.json', doc)).toBe(false);
    const large = Array.from({length:5}, (_,i) => ({
      ...base, id: 'collection_large_' + i, bookIds: ids.slice(0,5000)
    }));
    expect(() => assertCollectionsWritable(large)).toThrow(/size limit/);
  });
});
