/**
 * Service Worker Offline-First Completo — Marcenaria do Balbino
 * Compatível com GitHub Pages (caminhos relativos ./) e operação 100% sem internet.
 */

const CACHE_NAME = 'balbino-offline-v10';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './app.js',
  './styles/main.css',
  './js/calculations.js',
  './js/textures.js',
  './js/storage.js',
  './js/viewer3d.js',
  './js/pdfGenerator.js',
  './js/ui.js',
  './js/voiceParser.js',
  './vendor/tailwindcss.js',
  './vendor/lucide.min.js',
  './vendor/jspdf.umd.min.js',
  './vendor/jspdf.plugin.autotable.min.js',
  './vendor/three/three.module.js',
  './vendor/three/OrbitControls.js',
  './vendor/three/RoundedBoxGeometry.js',
  './vendor/three/RoomEnvironment.js',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './assets/menu-home.jpg',
  './assets/fundo-madeira.jpg',
  './assets/wood-tile-tex.jpg',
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
  './assets/woods/wood-12.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Busca versões limpas durante a instalação de uma nova versão do cache
      await Promise.all(
        PRECACHE_URLS.map(async (url) => {
          const req = new Request(url, { cache: 'reload' });
          const res = await fetch(req);
          if (!res.ok) {
            throw new Error(`Falha no precache (${res.status}): ${url}`);
          }
          await cache.put(url, res);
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
          .filter((key) => key !== CACHE_NAME)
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

  // 1. Cache-First com gravação dinâmica para Google Fonts (Playfair Display & Plus Jakarta Sans + .woff2)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedFont = await cache.match(request);
        if (cachedFont) return cachedFont;

        try {
          const networkResponse = await fetch(request);
          if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch (_) {
          // Offline sem fonte em cache ainda: responde vazio limpo para usar fallback tipográfico sem erro no console
          if (url.hostname === 'fonts.googleapis.com') {
            return new Response('', {
              status: 200,
              headers: { 'Content-Type': 'text/css; charset=utf-8' }
            });
          }
          return new Response('', { status: 504 });
        }
      })()
    );
    return;
  }

  // 2. Navegação SPA / PWA (GitHub Pages e atalhos ?tab=...): Cache-First com fallback para ./index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedIndex =
          (await cache.match('./index.html')) ||
          (await cache.match('./index.html', { ignoreSearch: true })) ||
          (await cache.match('./'));

        if (cachedIndex) {
          return cachedIndex;
        }

        try {
          const fresh = await fetch(request);
          if (fresh && fresh.ok) {
            await cache.put('./index.html', fresh.clone());
          }
          return fresh;
        } catch (_) {
          return (
            (await caches.match('./index.html', { ignoreSearch: true })) ||
            new Response('Aplicativo offline.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            })
          );
        }
      })()
    );
    return;
  }

  // 3. Arquivos locais do aplicativo: Estratégia Cache-First estrita (ignora ?v= para servir sempre do PRECACHE)
  if (url.origin === self.location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const exactMatch = await cache.match(request);
        if (exactMatch) return exactMatch;

        const cleanMatch = await cache.match(request, { ignoreSearch: true });
        if (cleanMatch) return cleanMatch;

        try {
          const networkResponse = await fetch(request);
          if (networkResponse && networkResponse.status === 200) {
            await cache.put(request, networkResponse.clone());
          }
          return networkResponse;
        } catch (_) {
          return new Response('Recurso offline não encontrado no cache.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        }
      })()
    );
  }
});
