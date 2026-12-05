import { collectionChildren, type BookCollection } from './collections';

/** Apply collection edits without persistence or cloud effects. Callers retain
 * their existing input normalisation, validation, authorisation and sync flow. */
export function appendCollection(
  current: BookCollection[], name: string, parentId: string | undefined,
  bookIds: string[], duplicate: 'ignore' | 'reject',
  makeId: () => string, now: () => number,
): BookCollection[] {
  if (parentId && !current.some(c => c.id === parentId && !c.deleted))
    throw new Error('Parent collection no longer exists.');
  // Names are unique among siblings, not across unrelated branches.
  if (collectionChildren(current, parentId || null).some(c =>
    c.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    if (duplicate === 'reject') throw new Error('A collection with this name already exists at that level.');
    return current;
  }
  return [...current, { id: makeId(), name, bookIds: [...bookIds],
    ...(parentId ? { parentId } : {}), updatedAt: now() }];
}

export function editCollectionMembership(
  current: BookCollection[], collectionId: string, bookId: string, include: boolean,
  now: () => number = Date.now,
): BookCollection[] {
  return current.map(c => {
    if (c.id !== collectionId || c.deleted) return c;
    const ids = new Set(c.bookIds);
    if (include) ids.add(bookId); else ids.delete(bookId);
    return { ...c, bookIds: [...ids], updatedAt: Math.max(now(), c.updatedAt + 1) };
  });
}

export function renameCollectionEntry(
  current: BookCollection[], collectionId: string, name: string,
  now: () => number = Date.now,
): BookCollection[] {
  return current.map(c => c.id === collectionId && !c.deleted
    ? { ...c, name, updatedAt: Math.max(now(), c.updatedAt + 1) } : c);
}
