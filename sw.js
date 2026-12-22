// Réseau d'abord : les visiteurs reçoivent la dernière version, le cache ne sert que hors ligne.
const CACHE = 'proressources-v2';

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(['./index.html', './assets/img/icon-192.png']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  // Supprime l'ancien cache 'proressources-store' de la version 2025.
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  e.respondWith(
    fetch(e.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          e.waitUntil(caches.open(CACHE).then((cache) => cache.put(e.request, copy)));
        }
        return response;
      })
      .catch(() => caches.match(e.request)),
  );
});
