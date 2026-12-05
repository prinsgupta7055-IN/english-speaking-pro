const CACHE='english-pro-v1.7.1-welcome';
const FILES=['./index.html','./cognito-config.js','./cognito-auth.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('english-pro-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
  if(e.request.mode==='navigate') {e.respondWith(fetch(e.request).catch(()=>caches.match('./index.html')));return;}
  e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));
});
