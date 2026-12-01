const CACHE='dropgram-shell-v2';
const SHELL=['./','./index.html','./styles.css','./features.css','./app.js','./features.js','./manifest.json','./icon.svg'];

self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.includes('/media/')||url.pathname.includes('/check')||url.pathname.includes('/send'))return;
  event.respondWith(fetch(event.request).catch(()=>caches.match(event.request).then(cached=>cached||caches.match('./index.html'))));
});
