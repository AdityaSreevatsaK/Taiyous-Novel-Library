import {describe,expect,it} from 'vitest';
import {cataloguePage, catalogueHistoryState, readCatalogueHistoryPage} from './catalogue-page';
describe('bounded catalogue pages',()=>{
  it('covers 5,000 results without overlap or omission',()=>{
    const seen:number[]=[];
    for(let n=1;n<=42;n++){
      const {start,end,page,pages}=cataloguePage(5000,n);
      expect(page).toBe(n);expect(pages).toBe(42);expect(end-start).toBeLessThanOrEqual(120);
      for(let i=start;i<end;i++)seen.push(i);
    }
    expect(seen).toEqual(Array.from({length:5000},(_,i)=>i));
  });
  it('clamps deleted or empty results and invalid page requests',()=>{
    expect(cataloguePage(0,4)).toEqual({page:1,pages:1,start:0,end:0});
    expect(cataloguePage(121,9)).toEqual({page:2,pages:2,start:120,end:121});
    expect(cataloguePage(500,NaN).page).toBe(1);
    expect(cataloguePage(500,-2).page).toBe(1);
  });
});

describe('catalogue page history', () => {
  it('restores the logical page for the exact route and preserves unrelated state', () => {
    const state = catalogueHistoryState({ other: true }, '/library', 42);
    expect(state).toMatchObject({ other: true });
    expect(readCatalogueHistoryPage(state, '/library')).toBe(42);
    expect(readCatalogueHistoryPage(state, '/offline')).toBe(1);
    expect(cataloguePage(5000, readCatalogueHistoryPage(state, '/library')).start).toBe(4920);
  });
  it('handles absent, malformed and stale state without skipping books', () => {
    for (const state of [null, [], {}, { taiyouCataloguePage: { path: '/library', page: '42' } },
      catalogueHistoryState(null, '/library', -1), catalogueHistoryState(null, '/library', Infinity)])
      expect(readCatalogueHistoryPage(state, '/library')).toBe(1);
    expect(cataloguePage(121, readCatalogueHistoryPage(catalogueHistoryState(null, '/library', 42), '/library')).page).toBe(2);
  });
});
