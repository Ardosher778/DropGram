const service='paxtagram-release-v14';
const shell=['./','./index.html','./styles.css','./auth.css','./app.js','./auth-upgrade.js','./api-config.js','./realtime.js','./manifest.json','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(service).then(async c=>{await c.addAll(shell);await self.skipWaiting()})));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==service)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;if(/\.(js|css|html)$/.test(u.pathname)||u.pathname==='/'||u.pathname.endsWith('/'))e.respondWith(fetch(e.request).then(r=>{const copy=r.clone();caches.open(service).then(c=>c.put(e.request,copy));return r}).catch(()=>caches.match(e.request)));else e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')self.skipWaiting()});
