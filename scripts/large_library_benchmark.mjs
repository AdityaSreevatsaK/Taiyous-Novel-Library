/** Synthetic production-build browser benchmark; no private data or network credentials.
 * Results are observational, not universal latency targets. */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const origin = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const counts = [500,1000,5000];
const report=[];
const browser=await chromium.launch({headless:true});
try {
  for(const count of counts){
    const context=await browser.newContext({viewport:{width:1366,height:768}});
    try {
      await context.route('**/api/library?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({connected:false})}));
      await context.route('**/api/owner?**',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({configured:false,unlocked:false,expiresAt:null})}));
      await context.route('https://images.unsplash.com/**',route=>route.abort());
      const page=await context.newPage();
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(origin+'/library',{waitUntil:'domcontentloaded',timeout:30000});
      await page.locator('.app-shell').waitFor();
      const seedMs=await page.evaluate(async n=>{
        const start=performance.now();
        const request=indexedDB.open('folio-personal-library-v1',3);
        const db=await new Promise((resolve,reject)=>{
          request.onupgradeneeded=()=>{for(const name of ['books','files','covers','archivedBooks'])if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name,{keyPath:'id'})};
          request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
        });
        const tx=db.transaction('books','readwrite');
        const store=tx.objectStore('books');
        for(let i=0;i<n;i++)store.put({
          id:i.toString(16).padStart(24,'0'),title:'Synthetic Benchmark Novel '+String(i).padStart(4,'0'),
          author:'Synthetic Author',originalFileName:'fixture.epub',importedAt:1000+i,size:128,
          metadataScanned:true,progress:i%72,personalTags:['Benchmark'],
        });
        await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error)});
        db.close();return Math.round(performance.now()-start);
      },count);
      const tiles=page.locator('.book-grid .book-tile');
      const start=performance.now();
      await page.reload({waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(n=>document.querySelectorAll('.book-grid .book-tile').length===Math.min(n,120),count,{timeout:90000});
      const catalogueMs=Math.round(performance.now()-start);
      const domNodes=await page.evaluate(()=>document.getElementsByTagName('*').length);
      const controls=page.getByRole('navigation',{name:'Catalogue pages',exact:true});
      if(!(await controls.locator('.catalogue-page-range').textContent())?.includes('of '+count+' novels'))throw Error('Full catalogue count missing');
      const pageStart=performance.now();
      await controls.getByRole('combobox',{name:'Choose catalogue page'}).selectOption(String(Math.ceil(count/120)));
      const lastTitle='Synthetic Benchmark Novel '+String(count-1).padStart(4,'0');
      await tiles.getByRole('link',{name:'View details for '+lastTitle}).waitFor({timeout:30000});
      if(await tiles.count()!==count%120 && count%120!==0)throw Error('Last page count incorrect');
      const lastPageMs=Math.round(performance.now()-pageStart);
      // Returning from an ordinary catalogue detail must restore the exact
      // logical page, including the final partial page.
      await tiles.getByRole('link',{name:'View details for '+lastTitle}).click();
      await page.waitForURL('**/novels/synthetic-benchmark-novel-'+String(count-1).padStart(4,'0'),{timeout:30000});
      await page.goBack();
      await tiles.getByRole('link',{name:'View details for '+lastTitle}).waitFor({timeout:30000});
      if(await controls.getByRole('combobox',{name:'Choose catalogue page'}).inputValue()!==String(Math.ceil(count/120)))throw Error('Catalogue history page was not restored');
      const search=page.getByRole('textbox',{name:'Search within current list'});
      const title='Synthetic Benchmark Novel '+String(count-1).padStart(4,'0');
      const searchStart=performance.now();
      await search.fill(title);
      await page.waitForFunction(()=>document.querySelectorAll('.book-grid .book-tile').length===1,undefined,{timeout:30000});
      if(await tiles.first().getByRole('link',{name:'View details for '+title}).count()!==1)throw Error('Search result incorrect');
      const searchMs=Math.round(performance.now()-searchStart);
      const detailStart=performance.now();
      await tiles.first().getByRole('link',{name:'View details for '+title}).click();
      await page.waitForURL('**/novels/synthetic-benchmark-novel-'+String(count-1).padStart(4,'0'),{timeout:30000});
      const detailMs=Math.round(performance.now()-detailStart);
      if(errors.length)throw Error('Browser errors: '+errors.join(' | '));
      const row={books:count,seedMs,catalogueMs,lastPageMs,searchMs,detailMs,domNodes};
      report.push(row);console.log('CATALOGUE_BENCHMARK '+JSON.stringify(row));
    }finally{await context.close()}
  }
}finally{await browser.close()}
await mkdir('artifacts',{recursive:true});
await writeFile('artifacts/catalogue-benchmark.json',JSON.stringify({viewport:'1366x768',engine:'Chromium',fixture:'synthetic local metadata; bounded 120-book pages',results:report},null,2)+'\n');
