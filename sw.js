const CACHE_NAME = 'yanmo-sprint-v1';
const CORE_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './workbench/css/app.css',
  './workbench/js/core.js',
  './workbench/js/qr.js',
  './workbench/js/sync.js',
  './workbench/js/mod_desk.js',
  './workbench/js/mod_politics.js',
  './workbench/js/mod_english.js',
  './workbench/js/mod_pro.js',
  './workbench/js/app.js',
  './workbench/cijian.html',
  './workbench/assets/icon-192.png',
  './workbench/js/data/en_archive_index.js',
  './workbench/js/data/en_vocab_cards.js',
  './workbench/js/data/politics_data.js',
  './workbench/js/data/pro_knowledge.js',
  './workbench/js/data/pro_exams.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_SHELL).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-First for immutable SVG/image/pdf assets
  if (/\.(svg|png|jpe?g|webp|pdf|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-First for HTML / JS / CSS so pushes update cleanly while working offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
