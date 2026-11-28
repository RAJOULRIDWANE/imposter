const CACHE = 'imposter-v3';
const FILES = ['./','./index.html','./style.css','./app.js','./words.js','./manifest.json','./icon-192.png','./icon-512.png',
  './vendor/iconify-icon.min.js','./vendor/icons.js',
  './fonts/cairo-arabic-600-normal.woff2','./fonts/cairo-arabic-800-normal.woff2','./fonts/cairo-latin-600-normal.woff2','./fonts/cairo-latin-800-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res;
  }).catch(() => caches.match('./index.html'))));
});
