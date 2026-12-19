// Offline support for the Mixbox Studio web app.
// App files: network first (so updates arrive), cached copy when offline.
// Digital Node samples: cached the first time they're played, then served from the cache.
const BUILD = '__BUILD__';
const SHELL = 'mixbox-shell-' + BUILD, SAMPLES = 'mixbox-samples-v1';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'lame.min.js', 'pwa.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'samples/Digital%20Node/index.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== SAMPLES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (/\.wav$/i.test(url.pathname)) {
    e.respondWith(caches.open(SAMPLES).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res;
    }));
    return;
  }
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
