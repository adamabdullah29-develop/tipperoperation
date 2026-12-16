const CACHE_NAME = 'poreia-safety-compliance-v4';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app-overrides.css',
  './app.js',
  './manifest.json',
  './safety-icon.svg',
  '../tipper-operation/style.css',
  '../tipper-operation/pages/overview.css',
  '../tipper-operation/pages/vessels.css',
  '../tipper-operation/pages/stockpiles.css',
  '../tipper-operation/pages/delivery.css',
  '../tipper-operation/pages/reports.css',
  '../tipper-operation/pages/settings.css',
  '../tipper-operation/styles/operations.css',
  '../tipper-operation/styles/responsive.css',
  '../tipper-operation/port-cargo-ship.jpeg',
  '../tipper-operation/port-inventory.jpeg',
  '../tipper-operation/stockpile-containers.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('poreia-safety-compliance-') && key !== CACHE_NAME)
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
          if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()));
      return response;
    }))
  );
});
