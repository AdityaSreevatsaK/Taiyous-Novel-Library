import {describe,expect,it} from 'vitest';
import {cataloguePage} from './catalogue-page';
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
