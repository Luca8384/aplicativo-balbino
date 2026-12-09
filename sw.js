const CACHE_VERSION = 'balbino-pwa-v2.2.0';
const CACHE_NAME = CACHE_VERSION;
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles/main.css?v=2.2.0',
  './app.js?v=2.2.0',
  './js/calculations.js',
  './js/textures.js',
  './js/storage.js',
  './js/viewer3d.js',
  './js/pdfGenerator.js',
  './js/ui.js',
  './js/voiceParser.js',
  './assets/menu-home.jpg?v=2',
  './assets/wood-tile-tex.jpg',
  './assets/fundo-madeira.jpg',
  './assets/woods/wood-01.jpg',
  './assets/woods/wood-02.jpg',
  './assets/woods/wood-03.jpg',
  './assets/woods/wood-04.jpg',
  './assets/woods/wood-05.jpg',
  './assets/woods/wood-06.jpg',
  './assets/woods/wood-07.jpg',
  './assets/woods/wood-08.jpg',
  './assets/woods/wood-09.jpg',
  './assets/woods/wood-10.jpg',
  './assets/woods/wood-11.jpg',
  './assets/woods/wood-12.jpg',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

const EXTERNAL_CDN_ASSETS = [
  'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
  'https://cdn.tailwindcss.com',
  'https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/geometries/RoundedBoxGeometry.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/environments/RoomEnvironment.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await cache.addAll(APP_SHELL_ASSETS);

      // Best-effort pre-cache of CDN dependencies for full offline capability
      await Promise.allSettled(
        EXTERNAL_CDN_ASSETS.map(async (url) => {
          try {
            const req = new Request(url, { mode: 'cors' });
            const res = await fetch(req);
            if (res.ok) {
              await cache.put(url, res);
            }
          } catch (_) {
            // Fallback to no-cors opaque caching if CORS isn't exposed on a CDN redirect
            try {
              const opaqueRes = await fetch(new Request(url, { mode: 'no-cors' }));
              await cache.put(url, opaqueRes);
            } catch (__e) {
              // Ignored during offline install; will cache on first online load
            }
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((oldKey) => caches.delete(oldKey))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;

  // HTML Navigation fallback for SPA / Google Play TWA offline launch
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          const cache = await caches.open(CACHE_VERSION);
          cache.put('./index.html', networkResponse.clone());
          return networkResponse;
        } catch (_) {
          const cached = await caches.match('./index.html') || await caches.match('./');
          return cached;
        }
      })()
    );
    return;
  }

  // Para arquivos locais do próprio app, prioriza rede com fallback imediato ao cache (evita versão defasada e mantém 100% offline)
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const fresh = await fetch(request, { cache: 'no-store' });
          if (fresh && fresh.status === 200) {
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch (_) {
          const cached = await cache.match(request, { ignoreSearch: true });
          if (cached) return cached;
          return new Response('Offline — recurso local indisponível.', { status: 503 });
        }
      })()
    );
    return;
  }

  // Cache-first com atualização em segundo plano para bibliotecas CDN externas
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      const cachedResponse = await cache.match(request, { ignoreSearch: url.origin === self.location.origin });

      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
            cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cachedResponse) {
        return cachedResponse;
      }

      const freshResponse = await fetchPromise;
      if (freshResponse) return freshResponse;

      return new Response('Offline — recurso indisponível no momento.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })()
  );
});
