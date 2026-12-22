// ApeX service worker: keeps the game page and 3D library available offline after the first visit.
const V='apex-v1',CORE=['/','/manifest.webmanifest','/icon-192.png','/icon-512.png','/privacy.html'],LIB='https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all([c.addAll(CORE),fetch(LIB,{mode:'no-cors'}).then(r=>c.put(LIB,r)).catch(()=>{})])).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;const u=new URL(q.url);
 if(u.origin===location.origin&&u.pathname==='/'){e.respondWith(fetch(q).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(q,c));return r}).catch(()=>caches.match(q)));return}
 if(u.origin===location.origin||q.url===LIB){e.respondWith(caches.match(q).then(r=>r||fetch(q)))}});
