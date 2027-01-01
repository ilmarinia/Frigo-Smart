const CACHE='frigo-smart-v1.6.1-20261231';
const CORE=['./','./index.html','./styles.css?v=1.6.1','./core.js?v=1.6.1','./app.js?v=1.6.1','./family.js?v=1.6.1','./family-core.js?v=1.6.1','./firebase-config.js?v=1.6.1','./firebase-app-13.5.1.js','./firebase-auth-13.5.1.js','./firebase-firestore-13.5.1.js','./manifest.webmanifest','./apple-touch-icon.png','./icon.svg','./icon-192.png','./icon-512.png','./zxing-browser-0.2.1.min.js','./ocr-tesseract-6.0.1.min.js','./ocr-worker-6.0.1.min.js','./ocr-core-lstm-6.0.0.wasm.js','./ita.traineddata.gz'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('frigo-smart-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('./index.html')));return}
 e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(res=>{if(res.ok&&u.pathname.startsWith(new URL(self.registration.scope).pathname)){let cp=res.clone();caches.open(CACHE).then(c=>c.put(e.request,cp));}return res})))
});
