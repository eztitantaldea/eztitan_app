const CACHE_NAME = 'eztitan-shell-v15';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css?v=13',
  './form-styles.css',
  './config.js',
  './js/state.js',
  './js/api.js',
  './js/auth.js',
  './js/ui.js',
  './js/forms.js',
  './js/price.js',
  './js/app.js?v=15',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './logo.svg?v=13'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith('eztitan-shell-') && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then(async response => {
        if (response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return caches.match(new URL('./index.html', self.registration.scope).href);
        }
        throw new Error(`Offline and no cached response for ${request.url}`);
      })
  );
});
