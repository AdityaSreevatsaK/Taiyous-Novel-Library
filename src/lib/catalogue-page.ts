/** Bounded grid render; filters and sorting operate on the full catalogue. */
export const CATALOGUE_PAGE_SIZE = 120;
export function cataloguePage(total:number,requested:number){
  const pages=Math.max(1,Math.ceil(total/CATALOGUE_PAGE_SIZE));
  const page=Math.max(1,Math.min(pages,Number.isSafeInteger(requested)?requested:1));
  const start=(page-1)*CATALOGUE_PAGE_SIZE;
  return {page,pages,start,end:Math.min(start+CATALOGUE_PAGE_SIZE,total)};
}

const HISTORY_KEY = 'taiyouCataloguePage';

/** Read only a valid page for this exact browser history entry's route. */
export function readCatalogueHistoryPage(state: unknown, path: string): number {
  if (!state || typeof state !== 'object') return 1;
  const saved = (state as Record<string, unknown>)[HISTORY_KEY];
  if (!saved || typeof saved !== 'object') return 1;
  const { path: savedPath, page } = saved as { path?: unknown; page?: unknown };
  return savedPath === path && typeof page === 'number' && Number.isSafeInteger(page) && page >= 1 ? page : 1;
}

/** Preserve unrelated history state; do not include search queries or book data. */
export function catalogueHistoryState(state: unknown, path: string, page: number) {
  const previous = state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  return { ...previous, [HISTORY_KEY]: { path, page } };
}
