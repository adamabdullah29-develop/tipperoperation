const CACHE_PREFIX = 'harborline-shell-';
const CACHE_NAME = CACHE_PREFIX + 'v59';
const APP_SHELL = [
  './',
  './index.html',
  './vessels.html',
  './stockpiles.html',
  './delivery.html',
  './reports.html',
  './settings.html',
  './shell.html',
  './bootstrap.js',
  './app-core.js',
  './app.js',
  './pages/overview.js',
  './pages/vessels.js',
  './pages/stockpiles.js',
  './pages/delivery.js',
  './pages/reports.js',
  './pages/settings.js',
  './pages/overview.css',
  './pages/vessels.css',
  './pages/stockpiles.css',
  './pages/delivery.css',
  './pages/reports.css',
  './pages/settings.css',
  './styles/operations.css',
  './styles/responsive.css',
  './style.css',
  './manifest.json',
  './harborline-icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './port-cargo-ship.jpeg',
  './port-inventory.jpeg',
  './stockpile-containers.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch((error) => {
        if (cached) return cached;
        throw error;
      });
      return cached || network;
    })
  );
});
