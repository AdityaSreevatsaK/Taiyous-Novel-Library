/** Bounded grid render; filters and sorting operate on the full catalogue. */
export const CATALOGUE_PAGE_SIZE = 120;
export function cataloguePage(total:number,requested:number){
  const pages=Math.max(1,Math.ceil(total/CATALOGUE_PAGE_SIZE));
  const page=Math.max(1,Math.min(pages,Number.isSafeInteger(requested)?requested:1));
  const start=(page-1)*CATALOGUE_PAGE_SIZE;
  return {page,pages,start,end:Math.min(start+CATALOGUE_PAGE_SIZE,total)};
}
