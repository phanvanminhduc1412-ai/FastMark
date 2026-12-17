/* =========================================================
   FASTMARK SERVICE WORKER
   Cache-first cho assets → offline 100% sau lần đầu
   Bump VERSION khi thêm/xoá file để force refresh
   ========================================================= */
const VERSION = 'fastmark-v1.0.0';
const STATIC_CACHE = `${VERSION}-static`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

/* Danh sách file cần cache để chạy offline */
const STATIC_FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './css/modules.css',
  './css/modules2.css',
  './css/modules3.css',
  './css/modules4.css',
  './css/modules5.css',
  './js/database.js',
  './js/settings.js',
  './js/app.js',
  './js/answer-key.js',
  './js/exam.js',
  './js/dashboard.js',
  './js/omr.js',
  './js/grading.js',
  './js/grade.js',
  './js/format.js',
  './js/batch.js',
  './js/history.js',
  './js/classes.js',
  './js/statistics.js',
  './js/backup.js',
  './js/reports.js',
  './js/regrade.js',
  './js/app-check.js',
  './js/search.js',
  './js/test-suite.js',
  './assets/i1.png',
  './assets/icon-192.svg',
  './assets/icon-512.svg',
  './assets/icon-maskable.svg'
];

/* ---------- Install: cache tất cả ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      // addAll fail toàn bộ nếu 1 file miss → dùng từng cái để an toàn
      return Promise.all(
        STATIC_FILES.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[SW] Không cache được:', url, err.message);
            return null;
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

/* ---------- Activate: dọn cache cũ ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((k) => !k.startsWith(VERSION))
        .map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

/* ---------- Fetch: cache-first, fallback network ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Chỉ cache same-origin
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;

      // Chưa có → fetch mạng → cache lại (runtime)
      return fetch(req).then((res) => {
        if (!res || res.status !== 200 || res.type === 'opaque') return res;
        const copy = res.clone();
        caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => {
        // Offline + không có cache → trả fallback cho HTML
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});

/* ---------- Message: cho phép app trigger skipWaiting ---------- */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});