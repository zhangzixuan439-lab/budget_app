const scope=self.registration.scope;
const prefix='forest-money:'+scope+':';
const cacheName=prefix+'c7f2078a6624';
const entry=new URL('index.html',scope).href;
const files=['index.html','cloud.js','supabase.js','manifest.json','icon-180.png','icon-192.png','icon-512.png'].map(f=>new URL(f,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName);
 await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting()
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);url.search='';url.hash='';
 if(req.method!=='GET'||(url.href!==scope&&!files.includes(url.href)))return;
 const target=url.href===scope?entry:url.href;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheName);
  try{
   const res=await fetch(req);
   if(res.ok&&!res.redirected){try{await cache.put(target,res.clone())}catch{}return res}
   return await cache.match(target)||res
  }catch{return await cache.match(target)||Response.error()}
 })())
});