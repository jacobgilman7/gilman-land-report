// Keeps the app itself on the phone so it opens with no signal.
// The app's own files: try the network first (so updates land), fall back to the saved copy after a few seconds.
// Pinned library files from jsDelivr: saved copy first. Supabase and weather requests are never touched.
const CACHE='glr-shell-v4';
const SHELL=['./','index.html','style.css','app.js','reader.js','astro.js','config.js','manifest.webmanifest',
 'icons/icon-512.png','icons/apple-touch-icon.png',
 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
 'https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.umd.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('glr-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const timeout=(p,ms)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('slow')),ms);p.then(v=>{clearTimeout(t);res(v)},e=>{clearTimeout(t);rej(e)})});
async function networkFirst(req,key){const c=await caches.open(CACHE);const net=fetch(req).then(r=>{if(r&&r.ok)c.put(key,r.clone());return r});
 try{return await timeout(net,4000)}catch(e){const hit=await c.match(key,{ignoreSearch:true});if(hit)return hit;return net}}
async function cacheFirst(req){const c=await caches.open(CACHE);const hit=await c.match(req);if(hit)return hit;const r=await fetch(req);if(r&&r.ok)c.put(req,r.clone());return r}
self.addEventListener('fetch',e=>{const req=e.request;if(req.method!=='GET')return;const u=new URL(req.url);
 if(u.origin===location.origin){
  if(req.mode==='navigate'){e.respondWith(networkFirst(req,new URL('index.html',self.registration.scope).href));return}
  if(/\.(js|css|html)$/.test(u.pathname)&&!u.pathname.endsWith('/sw.js')){e.respondWith(networkFirst(req,u.origin+u.pathname));return}
  if(u.pathname.includes('/icons/')){e.respondWith(cacheFirst(req));return}
  return}
 if(u.hostname==='cdn.jsdelivr.net'&&/@v?\d/.test(u.pathname)){e.respondWith(cacheFirst(req));return}});
