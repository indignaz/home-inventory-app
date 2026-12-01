// Offline support: the whole app is cached on first visit, served from the
// cache afterwards, and refreshed in the background whenever a network exists.
const CACHE = 'home-inventory-v3';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.json',
  'js/app.js',
  'js/db.js',
  'js/logic.js',
  'js/emoji.js',
  'js/demo.js',
  'js/backup.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const refresh = fetch(url.href, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      })
      .catch(() => null);
    if (cached) {
      e.waitUntil(refresh);
      return cached;
    }
    return (await refresh) || new Response('Offline', { status: 503, statusText: 'Offline' });
  })());
});
