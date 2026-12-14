import { pathToFileURL } from 'node:url';
const { chromium, firefox, webkit } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const origin=process.env.SMOKE_URL || 'http://127.0.0.1:4174';
const engines={chromium,firefox,webkit};
const names=(process.env.PREVIEW_BROWSERS || 'chromium').split(',');
for(const name of names){
  if(!engines[name])throw Error('Unknown browser '+name);
  const browser=await engines[name].launch({headless:true});
  try{
    for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
      const context=await browser.newContext({viewport,acceptDownloads:true});
      try{
        const page=await context.newPage();
        const errors=[];const unexpected=[];
        page.on('pageerror',err=>errors.push(err.stack || err.message));
        await context.route('**/*',route=>{
          const url=new URL(route.request().url());
          if((url.origin===origin && !url.pathname.startsWith('/api/')) || url.protocol==='blob:' || url.protocol==='data:')return route.continue();
          unexpected.push(url.origin+url.pathname);return route.abort();
        });
        await page.goto(origin,{waitUntil:'domcontentloaded'});
        await page.getByRole('heading',{name:'Smart Reader Formatter'}).waitFor();
        await page.getByRole('button',{name:'Open sample novel'}).click();
        await page.locator('.reader-shell').waitFor();
        await page.getByRole('button',{name:'Reading preferences'}).click();
        const detector=page.getByLabel('DIALOGUE DETECTION');
        await detector.selectOption('smart');
        await page.getByLabel('DETECTION SENSITIVITY').selectOption('balanced');
        await page.waitForFunction(()=>{
          const frame=document.querySelector('.reader-page iframe');
          const doc=frame?.contentDocument;
          const spans=Array.from(doc?.querySelectorAll('[data-taiyou-dialogue]')||[]);
          return spans.some(s=>s.textContent==='Are you leaving already?'&&frame.contentWindow.getComputedStyle(s).fontStyle==='italic') &&
            spans.some(s=>s.textContent==='The train is leaving.'&&frame.contentWindow.getComputedStyle(s).fontStyle==='italic');
        });
        const content=await page.locator('.reader-page iframe').evaluate(frame=>{
          const doc=frame.contentDocument;
          const p=Array.from(doc.querySelectorAll('p')).find(p=>p.textContent.startsWith('I walked towards'));
          return {text:doc.body.textContent,narration:!!p?.querySelector('[data-taiyou-dialogue]')};
        });
        if(content.narration||!content.text.includes('Why was I so anxious?'))throw Error('Narration classification changed');
        await page.getByLabel('THIS NOVEL').selectOption('off');
        await page.waitForFunction(()=>{
          const frame=document.querySelector('.reader-page iframe');
          const doc=frame?.contentDocument;
          return !!doc?.body?.textContent?.includes('The train is leaving.')&&!doc.querySelector('[data-taiyou-dialogue]');
        });
        await page.locator('.reader-loading').waitFor({state:'detached'});
        // "Use global setting" restores smart, not quote-only. Prove both
        // override inheritance and explicit switching to production quotes.
        await page.getByLabel('THIS NOVEL').selectOption('default');
        await page.waitForFunction(()=>{
          const doc=document.querySelector('.reader-page iframe')?.contentDocument;
          return !!doc && Array.from(doc.querySelectorAll('[data-taiyou-dialogue]')).some(s=>s.textContent==='Are you leaving already?'&&s.getAttribute('data-taiyou-dialogue')!=='quote');
        });
        await page.locator('.reader-loading').waitFor({state:'detached'});
        await detector.selectOption('quotes');
        await page.waitForFunction(()=>{
          const doc=document.querySelector('.reader-page iframe')?.contentDocument;
          return !!doc?.querySelector('[data-taiyou-dialogue=""]')&&!doc.querySelector('[data-taiyou-dialogue]:not([data-taiyou-dialogue=""])');
        });
        await page.locator('.reader-loading').waitFor({state:'detached'});
        // Exercise cancellation/reopening while changing detection policy.
        // Do not swallow any uncaught EPUB.js navigation or queue errors.
        for (const mode of ['smart','off','structure','quotes']) {
          await detector.selectOption(mode);
        }
        await page.waitForFunction(()=>{
          const doc=document.querySelector('.reader-page iframe')?.contentDocument;
          return !!doc?.querySelector('[data-taiyou-dialogue=""]') &&
            !doc.querySelector('[data-taiyou-dialogue]:not([data-taiyou-dialogue=""])');
        });
        await page.locator('.reader-loading').waitFor({state:'detached'});
        // The settings shade intentionally intercepts navigation until dismissed.
        await page.locator('.reader-panel').getByRole('button',{name:'Close panel',exact:true}).click();
        await page.locator('.reader-panel-shade').waitFor({state:'detached'});
        await page.getByRole('button',{name:'Go to Smart Reader Sample details'}).click();
        await page.getByRole('heading',{name:'Smart Reader Formatter'}).waitFor();
        await page.getByRole('button',{name:'Open sample novel'}).click();
        await page.getByRole('button',{name:'Go to Smart Reader Sample details'}).click();
        await page.getByRole('heading',{name:'Smart Reader Formatter'}).waitFor();
        await page.getByRole('button',{name:'Open sample novel'}).click();
        await page.waitForFunction(()=>!!document.querySelector('.reader-page iframe')?.contentDocument?.querySelector('[data-taiyou-dialogue=""]'));
        await page.locator('.reader-loading').waitFor({state:'detached'});
        if(errors.length||unexpected.length)throw Error(JSON.stringify({errors,unexpected}));
        console.log('SMART_READER_PREVIEW '+JSON.stringify({engine:name,viewport,mode:'smart',privateRequests:unexpected.length}));
      }finally{await context.close()}
    }
  }finally{await browser.close()}
}
