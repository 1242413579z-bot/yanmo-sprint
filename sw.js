/* 研墨 · 考研冲刺工作台 PWA 离线缓存服务（轻量外壳 + 按需增量缓存 + 超时防卡死） */
const CACHE_NAME = 'yanmo-sprint-v4';
const CORE_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './workbench/icon-192.png',
  './workbench/css/app.css',
  './workbench/js/data/en_archive_index.js',
  './workbench/js/core.js',
  './workbench/js/qr.js',
  './workbench/js/sync.js',
  './workbench/js/mod_desk.js',
  './workbench/js/mod_politics.js',
  './workbench/js/mod_english.js',
  './workbench/js/mod_pro.js',
  './workbench/js/mod_ops.js',
  './workbench/js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_SHELL)).catch(() => {})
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

function networkWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('network-timeout')), ms);
    fetch(req).then((res) => {
      clearTimeout(timer);
      resolve(res);
    }, (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigations & core shell: try network up to 4s, update cache on success, else fall back to cached shell immediately
  const isNav = req.mode === 'navigate';
  const isCoreFile = CORE_SHELL.some((p) => {
    const abs = new URL(p, self.registration.scope).href;
    return url.href === abs || url.href.split('?')[0] === abs;
  });

  if (isNav || isCoreFile) {
    event.respondWith(
      networkWithTimeout(req, 4000).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))
      )
    );
    return;
  }

  // Heavy static content (HTML reading/cijian/SVGs/PDFs/data JS): cache-first to stay responsive offline & on slow CDN
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
