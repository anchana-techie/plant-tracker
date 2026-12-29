/* Makes the app installable and able to open without internet.
   App files: newest copy from the network, saved copy if the network is slow (4 s) or down.
   Google (login, plants, photos, AI) is never saved here. Life Tracker and Game Hub share this
   web address, so this file only touches its own cache. */
const CACHE = 'plant-tracker-3';
const FILES = ['./', 'style.css', 'config.js', 'app.js', 'icon.svg', 'icon-rose-192.png', 'icon-rose-512.png', 'leaves-top.svg', 'leaves-top-dark.svg', 'leaves-left.svg', 'leaves-left-dark.svg', 'leaves-right.svg', 'leaves-right-dark.svg', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
});

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('plant-tracker-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? './' : url.origin + url.pathname; // ?v= numbers share one saved copy
  const net = fetch(url.href, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key);
    if (!saved) return net;
    const slow = new Promise(done => setTimeout(done, 4000, saved.clone()));
    return Promise.race([net, slow]).catch(() => saved);
  })());
});
