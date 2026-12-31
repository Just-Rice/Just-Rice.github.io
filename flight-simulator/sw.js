// Keeps a copy of the game on the device so it starts without a connection.
const CACHE='flight-sim-v3';
const FILES=['./','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const BASE=new URL('./',self.location).pathname;
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  // other projects share this site, so only ever remove this game's old copies
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('flight-sim-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET' || url.origin!==location.origin || !url.pathname.startsWith(BASE)) return;
  const rel=url.pathname.slice(BASE.length), key=rel===''||rel==='index.html' ? './' : FILES.includes(rel) ? rel : null;
  if(!key) return;
  // answer from the saved copy at once, and refresh it in the background for next time
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(key);
    const net=fetch(e.request).then(async r=>{ if(r.ok&&!r.redirected) await c.put(key,r.clone()); return r; });
    if(hit){ e.waitUntil(net.catch(()=>{})); return hit; }
    return net;
  }));
});
