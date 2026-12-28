// Keeps a copy of the app so it still opens in a shop with no signal.
const C="maltid-1",FONTS=["fonts.googleapis.com","fonts.gstatic.com"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(["/","/manifest.webmanifest","/icon.png"])).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.pathname.startsWith("/api/"))return;
if(FONTS.includes(u.hostname)){e.respondWith(caches.open(C).then(async c=>{const hit=await c.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok||r.type==="opaque")c.put(e.request,r.clone());return r}));return}
if(u.origin!==location.origin)return;
const key=e.request.mode==="navigate"?"/":u.pathname;
e.respondWith(caches.open(C).then(async c=>{const net=fetch(e.request).then(r=>{if(r.ok)c.put(key,r.clone());return r});net.catch(()=>{});const hit=await c.match(key);if(!hit)return net;
return Promise.race([net,new Promise(r=>setTimeout(r,3000,hit))]).then(r=>r.ok?r:hit,()=>hit)}))});
