const CACHE='rangoli-studio-v2-12';
const ASSETS=['./','./index.html','./hardware.json','./manifest.webmanifest','./studio/studio.css?v=12','./studio/main.mjs?v=8','./studio/geometry.mjs','./studio/geometry.mjs?v=8','./studio/svg.mjs','./studio/raster.mjs','./studio/worker.mjs?v=8','./studio/ble.mjs?v=6','./studio/protocol.mjs','./studio/presets.mjs?v=7','./studio/preview.mjs?v=8','./samples/lotus.svg','./samples/lotus.png','./firmware/RangoliDiagnostic/RangoliDiagnostic.ino','./studio/icon-192.png','./studio/icon-512.png'];
const urls=new Set(ASSETS.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rangoli-studio-v2-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET'||new URL(request.url).origin!==location.origin)return;
 // Only handle this app's own resources. Avoid returning the simulator for unrelated paths.
 if(!urls.has(request.url))return;
 event.respondWith((async()=>{const cache=await caches.open(CACHE);
  try{const response=await fetch(request);if(response.ok){try{await cache.put(request,response.clone());}catch{}}return response;}
  catch{return await cache.match(request)||Response.error();}
 })());
});
