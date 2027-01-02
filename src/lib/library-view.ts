/** Sort, search and page for each library history entry, so Back from a novel
 * restores the list. Kept in page memory: browser history holds only a random
 * key, never what was searched for. */
export type LibrarySort = 'title' | 'recent' | 'added' | 'publication';
export interface LibraryView { sort: LibrarySort; query: string; page: number }

const KEY = 'taiyouLibraryView';
const views = new Map<string, LibraryView>();

function currentKey(): string | undefined {
  const key = (window.history.state as Record<string, unknown> | null)?.[KEY];
  return typeof key === 'string' ? key : undefined;
}

export function readLibraryView(): LibraryView | undefined {
  const key = currentKey();
  return key ? views.get(key) : undefined;
}

export function rememberLibraryView(view: LibraryView): void {
  const existing = currentKey();
  const key = existing ?? crypto.randomUUID();
  views.set(key, view);
  if (existing) return;
  try { window.history.replaceState({ ...window.history.state, [KEY]: key }, ''); }
  catch { /* The list still works when browser history is unavailable. */ }
}
