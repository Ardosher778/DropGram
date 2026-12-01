const service='paxtagram-shell-v7';
const shell=['./','./index.html','./styles.css','./auth.css','./features.css','./media-gifts.css','./release-notes.css','./release-bold.css','./profile-stories.css','./app.js','./auth-upgrade.js','./api-config.js','./profile-stories.js','./release-notes.js','./manifest.json','./icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(service).then(c=>c.addAll(shell))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==service).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.includes('/media/'))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))));});
