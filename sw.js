/* FarmaGuía — Service Worker (offline-first) */
const CACHE_NAME = 'farmaguia-offline-v2';
const ASSETS = [
  './',
  './index.html',
  './buscador.html',
  './familias.html',
  './establecimientos.html',
  './formas.html',
  './vias.html',
  './vencimiento.html',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('farmaguia-') && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    // ignoreSearch: buscador.html?q=Ibuprofeno debe funcionar sin conexión
    const cached = await cache.match(req, { ignoreSearch: sameOrigin });

    // Actualiza la caché en segundo plano cuando hay conexión (stale-while-revalidate)
    const network = fetch(req)
      .then((res) => {
        if (res && (res.type === 'opaque' || (res.ok && !res.redirected))) {
          const key = sameOrigin ? url.origin + url.pathname : req;
          cache.put(key, res.clone());
        }
        return res;
      })
      .catch(() => null);

    if (cached) {
      event.waitUntil(network);
      return cached;
    }

    const res = await network;
    if (res) return res;

    if (req.mode === 'navigate') {
      const fallback = await cache.match('./index.html');
      if (fallback) return fallback;
    }
    return new Response('Sin conexión', {
      status: 503,
      statusText: 'Offline',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  })());
});
