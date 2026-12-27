const CACHE_NAME = 'macrae-health-v26';
const FILES_TO_CACHE = ['./', './index.html', './gym-programmes.js', './manifest.json', './icon.svg', './icon-192.png', './assets/calf-press.jpg', './assets/dumbbell-shoulder-press.jpg', './assets/incline-barbell-press(1).jpg', './assets/leg-extensions(1).jpg', './assets/leg-press(1).jpg', './assets/low-to-high-cable-fly(1).jpg', './assets/pec-fly-machine(1).jpg', './assets/breakfast-oatmeal-banana-peanut-butter.jpg', './assets/snack-hard-boiled-eggs.jpg', './assets/lunch-chicken-protein-wraps.jpg', './assets/dinner-mexican-rice-tuna.jpg'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith('macrae-health-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/health/')) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
