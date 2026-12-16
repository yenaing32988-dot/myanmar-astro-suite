/* Static UI only. Never caches user profile or saved charts. Offline access is opt-in. */
const ROOT=new URL('./',self.registration.scope).href;
const PREFIX='myanmar-astro-suite-offline::'+ROOT+'::';
const CACHE=PREFIX+'v3.2';
const APP_URL=ROOT;
let disabled=false;
const assets=['manifest.webmanifest','icon-192.png','icon-512.png'].map(p=>new URL(p,ROOT).href);
const appResponse=async res=>res.ok&&res.type!=='opaque'&&new URL(res.url||APP_URL).origin===new URL(ROOT).origin&&(res.headers.get('content-type')||'').includes('text/html')&&(await res.clone().text()).includes('data-module="home"');
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const res=await fetch(APP_URL,{cache:'reload',credentials:'same-origin'});
  if(!await appResponse(res))throw Error('Application response unavailable');
  const cache=await caches.open(CACHE);
  await cache.put(APP_URL,res);
  // Icons are optional; HTML is self-contained.
  await Promise.allSettled(assets.map(async url=>{
    const x=await fetch(url,{cache:'reload',credentials:'same-origin'});
    if(x.ok&&(x.headers.get('content-type')||'').match(/image\/png|json|manifest/i))await cache.put(url,x);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data==='CLEAR_OFFLINE'){disabled=true;event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith(PREFIX))await caches.delete(key);event.ports[0]?.postMessage('CLEARED')})())}
});
self.addEventListener('fetch',event=>{
 if(disabled)return;
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==new URL(ROOT).origin)return;
 const isApp=url.href.split(/[?#]/)[0]===ROOT||url.href.split(/[?#]/)[0]===new URL('index.html',ROOT).href;
 if(req.mode==='navigate'&&isApp){
  event.respondWith((async()=>{
   try{
    const res=await fetch(req);
    if(!disabled&&await appResponse(res)){const cache=await caches.open(CACHE);await cache.put(APP_URL,res.clone());if(disabled)await caches.delete(CACHE)}
    else if(res.status===401||res.status===403||res.redirected||(res.ok&&(res.headers.get('content-type')||'').includes('text/html'))){for(const key of await caches.keys())if(key.startsWith(PREFIX))await caches.delete(key)}
    return res;
   }catch(error){
    const cache=await caches.open(CACHE),stored=await cache.match(APP_URL);
    if(stored)return stored;
    return new Response('Offline copy not available. Reconnect and enable offline mode.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
   }
  })());
 }else if(assets.includes(url.href)){
  event.respondWith((async()=>{try{return await fetch(req)}catch{const cache=await caches.open(CACHE);return await cache.match(req)||Response.error()}})());
 }
});
