/** Disposable-only real Pages/HF test for the large v1 index write path. */
import { chromium } from 'playwright';
import {
  origin, repo, assert, getApi, ownerContext, startIsolatedPages,
  stopIsolatedPages, chromiumCertificatePinArgs,
} from './isolated_hf_pages.mjs';

const path = 'data/personal/reviews/' + 'a'.repeat(24) + '.json';
let browser;
try {
  await startIsolatedPages();
  browser = await chromium.launch({headless:true,args:chromiumCertificatePinArgs()});
  const contexts = await Promise.all([ownerContext(browser,{width:1280,height:800}),
    ownerContext(browser,{width:390,height:844})]);
  // Use same-origin API-only blank pages; don't start the UI's automatic
  // background sync or alter actual account data.
  const pages = await Promise.all(contexts.map(async context => {
    await context.route(origin + '/__isolated_write_test', route =>
      route.fulfill({status:200,contentType:'text/html',body:'<title>Synthetic write probe</title>'}));
    const page = await context.newPage();
    await page.goto(origin + '/__isolated_write_test');
    const session = await getApi(page,'session');
    assert(session.status===200 && session.data?.repo===repo,'Disposable session mismatch');
    return page;
  }));
  const [a,b] = pages;
  const before = await getApi(a,'personal-bulk');
  assert(before.status===200 && Object.keys(before.data.records).length>=163,
    'Large synthetic private index not available');
  const record = before.data.records[path];
  const desired = {...record.value,rating:10,updatedAt:Date.now()};
  const result = await getApi(a,'personal',{
    method:'PATCH',headers:{'Content-Type':'application/json','X-Taiyou-Request':'personal-sync'},
    body:JSON.stringify({path,baseRevision:record.revision,value:desired}),
  });
  if(result.status!==200) {
    const safe = result.data || {};
    console.error('SAFE_LARGE_WRITE_DIAGNOSTIC',JSON.stringify({
      status:result.status,code:safe.code,phase:safe.phase,upstreamStatus:safe.upstreamStatus,
    }));
    throw Error('Large synthetic review PATCH did not commit');
  }
  const after = await getApi(b,'personal-bulk');
  assert(after.status===200 && after.data.records[path].value.rating===10 &&
    after.data.records[path].revision===result.data.revision,'Independent browser did not see committed rating');
  for(const [key,original] of Object.entries(before.data.records)) {
    if(key!==path) assert(after.data.records[key]?.revision===original.revision,
      'Unrelated synthetic record revision changed');
  }
  assert(Object.keys(after.data.records).length===Object.keys(before.data.records).length,
    'Large write changed unrelated record inventory');
  console.log('PASS: large real private review write, second browser confirmation, unrelated records preserved');
} finally {
  if(browser) await browser.close();
  await stopIsolatedPages();
}
