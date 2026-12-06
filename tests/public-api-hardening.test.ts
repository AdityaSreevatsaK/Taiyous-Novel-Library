import {describe,it,expect,vi,afterEach} from 'vitest';
import {boundedRequestText,RequestTooLarge} from '../functions/_lib/request-body';
import {PUBLIC_ORIGIN,sessionCookie,revokeSession} from '../functions/_lib/oauth';
import {onRequest as library} from '../functions/api/library';
import {onRequest as owner} from '../functions/api/owner';
import {onRequest as oauth} from '../functions/api/oauth/[action]';
const env={HF_OAUTH_SESSION_KEY:'01'.repeat(32),TAIYOU_OWNER_PASSPHRASE:'synthetic-owner-passphrase'};
const session={access:'hf_'+'a'.repeat(30),refresh:'synthetic-refresh-token',username:'AdityaSreevatsaK',expires:Date.now()+3600000};
afterEach(()=>vi.unstubAllGlobals());
describe('public API hardening',()=>{
  it('rejects all anonymous private routes before any provider request',async()=>{
    const upstream=vi.fn();vi.stubGlobal('fetch',upstream);
    for(const action of ['session','info','file','exists','personal','personal-bulk','personal-v2-preview','correct-metadata','correct-publication-status','delete-novel','upload']){
      const method=['correct-metadata','correct-publication-status','delete-novel','upload'].includes(action)?'POST':'GET';
      const response=await library({request:new Request(PUBLIC_ORIGIN+'/api/library?action='+action,{method}),env});
      expect(response.status).toBe(401);
      expect(response.headers.get('Cache-Control')).toContain('no-store');
      expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    }
    expect((await owner({request:new Request(PUBLIC_ORIGIN+'/api/owner?action=status'),env})).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('rejects an oversized actual stream even without Content-Length',async()=>{
    const req=new Request(PUBLIC_ORIGIN,{method:'POST',body:'é'.repeat(600)});
    await expect(boundedRequestText(req,1024)).rejects.toBeInstanceOf(RequestTooLarge);
    expect(await boundedRequestText(new Request(PUBLIC_ORIGIN,{method:'POST',body:'é'}),2)).toBe('é');
  });
  it('clears every app cookie and revokes only this session on valid logout',async()=>{
    const fetcher=vi.fn(async(_input:unknown,_init:RequestInit)=>new Response(null,{status:202}));vi.stubGlobal('fetch',fetcher);
    const cookie=(await sessionCookie(session,env)).split(';')[0];
    const request=new Request(PUBLIC_ORIGIN+'/api/oauth/logout',{method:'POST',headers:{Cookie:cookie,Origin:PUBLIC_ORIGIN,'X-Taiyou-Request':'logout'}});
    const response=await oauth({request,env});
    expect(await response.json()).toEqual({signedOut:true,revocationConfirmed:true});
    expect(response.headers.get('Set-Cookie')).toContain('__Host-taiyou_owner=;');
    expect(response.headers.get('Set-Cookie')).toContain('__Host-taiyou_session=;');
    expect(fetcher).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body))).toEqual({credentials:[session.access,session.refresh]});
  });
  it('does not claim revocation when the provider fails',async()=>{
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status:503})));
    expect(await revokeSession(session)).toBe(false);
    const cookie=(await sessionCookie(session,env)).split(';')[0];
    const response=await oauth({request:new Request(PUBLIC_ORIGIN+'/api/oauth/logout',{method:'POST',headers:{Cookie:cookie,Origin:PUBLIC_ORIGIN,'X-Taiyou-Request':'logout'}}),env});
    expect(await response.json()).toEqual({signedOut:true,revocationConfirmed:false});
    expect(response.headers.get('Set-Cookie')).toContain('Max-Age=0');
  });
  it('does not follow provider redirects or accept them as revocation',async()=>{
    const fetcher=vi.fn(async (_input:unknown,_init:RequestInit)=>new Response(null,{status:307,headers:{Location:'https://untrusted.example/'}}));
    vi.stubGlobal('fetch',fetcher);
    expect(await revokeSession(session)).toBe(false);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][1].redirect).toBe('manual');
  });
});
