import { describe, expect, it, vi } from 'vitest';
import { appendCollection, editCollectionMembership, renameCollectionEntry } from './collection-edits';
import type { BookCollection } from './collections';

const first = 'a'.repeat(24);
const second = 'b'.repeat(24);
const root: BookCollection = { id: 'root_collection', name: 'Fantasy', bookIds: [first], updatedAt: 100 };
const child: BookCollection = { id: 'child_collection', name: 'Series', parentId: root.id, bookIds: [second], updatedAt: 120 };
const deleted: BookCollection = { id: 'deleted_collection', name: 'Retired', bookIds: [first], updatedAt: 130, deleted: true };
const original = [root, child, deleted];
const makeId = () => 'new_collection';
const now = () => 50;

describe('collection edit domain', () => {
  it('preserves the two existing duplicate-name behaviours and avoids allocating an ID on a no-op', () => {
    const id = vi.fn(makeId);
    expect(appendCollection(original, 'FANTASY', undefined, [], 'ignore', id, now)).toBe(original);
    expect(() => appendCollection(original, 'series', root.id, [first], 'reject', id, now)).toThrow(/already exists/);
    expect(id).not.toHaveBeenCalled();
  });
  it('allows matching names at another level and retains initial direct membership', () => {
    const next = appendCollection(original, 'Fantasy', root.id, [second], 'reject', makeId, now);
    expect(next.slice(0, 3)).toEqual(original);
    expect(next[3]).toEqual({ id: 'new_collection', name: 'Fantasy', parentId: root.id, bookIds: [second], updatedAt: 50 });
    expect(original).toHaveLength(3);
    expect(appendCollection(original, 'Retired', undefined, [], 'ignore', makeId, now)).toHaveLength(4);
  });
  it('rejects missing or tombstoned parents before creating records', () => {
    for (const parent of ['missing_parent', deleted.id])
      expect(() => appendCollection(original, 'New', parent, [], 'ignore', makeId, now)).toThrow(/Parent collection/);
  });
  it('adds and removes direct membership immutably with monotonic timestamps', () => {
    const added = editCollectionMembership(original, root.id, second, true, now);
    expect(added[0].bookIds).toEqual([first, second]);
    expect(added[0].updatedAt).toBe(101);
    expect(added[1]).toBe(child);
    expect(added[2]).toBe(deleted);
    const removed = editCollectionMembership(added, root.id, first, false, now);
    expect(removed[0].bookIds).toEqual([second]);
    expect(removed[0].updatedAt).toBe(102);
    expect(root.bookIds).toEqual([first]);
    expect(editCollectionMembership(removed, deleted.id, second, true, now)[2]).toBe(deleted);
  });
  it('renames only the active target without changing membership or hierarchy', () => {
    const renamed = renameCollectionEntry(original, child.id, 'New title', now);
    expect(renamed[1]).toEqual({ ...child, name: 'New title', updatedAt: 121 });
    expect(renamed[0]).toBe(root);
    expect(renameCollectionEntry(original, deleted.id, 'Changed', now)[2]).toBe(deleted);
    expect(child.name).toBe('Series');
  });
});
