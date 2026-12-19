// Actual compiled dashboard, independent synthetic local catalogue only.
import { chromium } from 'playwright';
const origin = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({headless:true});
const titles = ['Sort Fixture 2','Sort Fixture 10','Sort Fixture 20'];
const collectionId = 'sort-fixture-collection';
const expected = {title:titles,recent:[titles[1],titles[2],titles[0]],added:[titles[2],titles[0],titles[1]],publication:[titles[2],titles[1],titles[0]]};
try {
  for (const viewport of [{width:1366,height:768},{width:390,height:844}]) {
    const context = await browser.newContext({viewport,serviceWorkers:'block'});
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({connected:false,configured:false,unlocked:false})});
      return route.continue();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.stack || error.message));
    await page.goto(origin+'/library');
    await page.locator('.app-shell').waitFor();
    await page.evaluate(({titles,collectionId}) => new Promise((resolve,reject) => {
      const request = indexedDB.open('folio-personal-library-v1',3);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('books','readwrite');
        const ids = titles.map((_,i)=>(i+1).toString(16).padStart(24,'0'));
        titles.forEach((title,i)=>tx.objectStore('books').put({
          id:ids[i],title,author:'Sort Author',originalFileName:'sort.epub',
          importedAt:[2000,1000,3000][i],lastOpenedAt:[4000,6000,5000][i],
          size:100,metadataScanned:true,progress:0,personalTags:['Sort Tag'],
          status:['Hiatus','Ongoing','Completed'][i]
        }));
        tx.objectStore('books').put({id:'f'.repeat(24),title:'Unrelated Book',author:'Other Author',originalFileName:'other.epub',importedAt:7000,size:100,metadataScanned:true,progress:0});
        tx.oncomplete = () => {
          db.close();
          localStorage.setItem('taiyou.personal-collections.v1',JSON.stringify({version:1,collections:[{id:collectionId,name:'Sort Collection',bookIds:ids,updatedAt:1000}]}));
          resolve();
        };
        tx.onerror=()=>{db.close();reject(tx.error);};
      };
    }),{titles,collectionId});
    async function checkSort(label) {
      const select=page.getByRole('combobox',{name:'Sort books',exact:true});
      await select.waitFor();
      if (!await select.isEnabled()) throw Error(label+': sort selector disabled');
      for (const [mode,order] of Object.entries(expected)) {
        await select.selectOption(mode);
        await page.waitForFunction(order => JSON.stringify([...document.querySelectorAll('.book-grid .tile-title')].map(x=>x.textContent.trim()))===JSON.stringify(order),order);
      }
    }
    for (const [label,path] of [['tag','/tags/sort%20tag'],['author','/authors/Sort%20Author'],['collection','/collections/'+collectionId]]) {
      await page.goto(origin+path);
      await page.getByRole('link',{name:'View details for '+titles[0],exact:true}).waitFor();
      await checkSort(label);
    }
    await page.goto(origin+'/library');
    await page.getByRole('textbox',{name:'Search all novels'}).fill('Sort Fixture');
    await page.getByRole('link',{name:'View details for '+titles[0],exact:true}).waitFor();
    await checkSort('global search');
    if(errors.length)throw Error(errors.join(' | '));
    await context.close();
    console.log('PASS: scoped sort controls and order '+viewport.width);
  }
} finally {await browser.close();}
