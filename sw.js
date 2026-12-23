// Network first so updates arrive; cache so it opens with no signal in the gym.
const CACHE = 'rung-v14';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'screens.js', 'logic.js', 'catalog.js', 'chart.js', 'native.js', 'plant.js', 'db.js', 'sheet.js', 'reorder.js', 'fonts/plus-jakarta-sans.woff2', 'fonts/source-serif-4.woff2', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
