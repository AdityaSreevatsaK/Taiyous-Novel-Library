// Read-only public boundary probe. No credentials, no real novel IDs, no valid
// mutation payloads. Never print private response contents.
const origin='https://taiyous-personal-library.pages.dev';
const cases=[
  ...['session','info','file','exists','personal','personal-bulk','personal-v2-preview'].map(action=>({path:'/api/library?action='+action,method:'GET'})),
  {path:'/api/library?action=file&path=data%2Flibrary.json',method:'GET'},
  {path:'/api/owner?action=status',method:'GET'},
  ...['correct-metadata','correct-publication-status','delete-novel','upload','personal','personal-bulk'].map(action=>({path:'/api/library?action='+action,method:'POST'})),
  ...['unlock','verify','lock'].map(action=>({path:'/api/owner?action='+action,method:'POST'}))
];
for(const {path,method} of cases){
  const result=await fetch(origin+path,{method,redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000),
    headers:{Accept:'application/json',...(method==='POST'?{'Content-Type':'application/json'}:{})},
    ...(method==='POST'?{body:'{}'}:{})});
  if(result.status!==401 || !result.headers.get('content-type')?.includes('application/json') ||
     !result.headers.get('cache-control')?.includes('no-store') ||
     result.headers.get('access-control-allow-origin')==='*'){
    throw Error('Public boundary failed: '+method+' '+path.split('&')[0]+' HTTP '+result.status);
  }
  await result.body?.cancel();
  console.log('Anonymous denied: '+method+' '+path.split('&')[0]);
}
const root=await fetch(origin+'/',{redirect:'manual',signal:AbortSignal.timeout(15000)});
const csp=root.headers.get('content-security-policy')||'';
if(root.status!==200||!csp.includes("frame-ancestors 'none'")||!csp.includes("script-src 'self'")||csp.includes("'unsafe-eval'"))
  throw Error('Public application security headers failed');
await root.body?.cancel();
console.log('PASS: public shell remains accessible; all tested private endpoints deny anonymous requests');
