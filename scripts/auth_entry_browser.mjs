// Exercise the production-origin entry UX using the actual compiled app,
// entirely isolated: every network request is intercepted; no live credentials.
import { chromium } from 'playwright';
const origin = 'https://taiyous-novel-library.pages.dev';
const base = process.env.SMOKE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({headless:true});
const assert = (condition, message) => {if (!condition) throw Error(message);};
async function fixture(status) {
  const context = await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
  let logins = 0;
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const json = (status, value) => route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
    if (url.pathname === '/api/oauth/login') {
      logins++;
      return route.fulfill({status:200,contentType:'text/html',body:'<title>Mock HF login</title><h1>Mock HF login</h1>'});
    }
    if (url.pathname === '/api/library') {
      const action = url.searchParams.get('action');
      if (action === 'session') return json(status, status === 200 ? {connected:true,repo:'AdityaSreevatsaK/Taiyous-Novels'} : {error:'fixture'});
      if (action === 'info') return json(200,{private:true});
      if (action === 'file') return json(200,{version:1,books:[]});
      if (action === 'personal-bulk') return json(200,{version:1,materialised:true,records:{}});
      return json(404,{error:'fixture'});
    }
    if (url.pathname.startsWith('/api/')) return json(200,{configured:false,unlocked:false});
    const response = await fetch(base + url.pathname + url.search);
    const headers = Object.fromEntries(response.headers);
    delete headers['content-encoding'];delete headers['content-length'];
    return route.fulfill({status:response.status,headers,body:Buffer.from(await response.arrayBuffer())});
  });
  const page = await context.newPage();
  return {context,page,logins:()=>logins};
}
try {
  const denied = await fixture(401);
  await denied.page.goto(origin + '/finished');
  await denied.page.getByRole('heading',{name:'Mock HF login'}).waitFor();
  assert(denied.logins()===1,'Expected one automatic OAuth entry');
  await denied.page.goto(origin + '/?oauth_error=invalid_callback');
  await denied.page.getByRole('button',{name:'Sign in with Hugging Face'}).waitFor();
  assert(denied.logins()===1 && await denied.page.locator('.app-shell').count()===0,'Failed callback rendered dashboard or looped');
  await denied.page.getByRole('button',{name:'Sign in with Hugging Face'}).click();
  await denied.page.getByRole('heading',{name:'Mock HF login'}).waitFor();
  assert(denied.logins()===2,'Manual retry did not initiate sign-in');
  await denied.context.close();
  const unavailable = await fixture(502);
  await unavailable.page.goto(origin);
  await unavailable.page.getByRole('button',{name:'Try again'}).waitFor();
  assert(unavailable.logins()===0 && await unavailable.page.locator('.app-shell').count()===0,'Outage misclassified as missing login');
  await unavailable.context.close();
  const valid = await fixture(200);
  await valid.context.addInitScript(() => sessionStorage.setItem('taiyou.oauth-entry-attempt.v1','/finished'));
  await valid.page.goto(origin);
  await valid.page.locator('.app-shell').waitFor();
  assert(valid.logins()===0,'Authenticated session redirected');
  assert(new URL(valid.page.url()).pathname==='/finished','Successful sign-in did not restore the local route');
  await valid.context.close();
  console.log('PASS: production entry, one automatic redirect, callback retry, outage and authenticated session');
} finally { await browser.close(); }
