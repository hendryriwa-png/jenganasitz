/* JengaNasi service worker — network-first with an offline fallback.
   Live prices and stock always come from the network; the cache only keeps
   static assets and the offline page so the app never shows a browser error. */
const VERSION = '2026-12-07-2';
const SHELL_CACHE = `jenganasi-shell-${VERSION}`;
const RUNTIME_CACHE = `jenganasi-runtime-${VERSION}`;
const OFFLINE_URL = '/offline.html';

const PRECACHE = [
  OFFLINE_URL,
  '/legal.html',
  '/manifest.json',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/apple-touch-icon.png',
  '/assets/product-placeholder.svg'
];

const PRIVATE_PAGES = /^\/(admin|vendor|customer)(\.html)?\/?$/;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(PRECACHE.map(async url => {
      try {
        await cache.add(new Request(url, {cache: 'reload'}));
      } catch {
        /* A missing optional asset must not block the worker install. */
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key !== SHELL_CACHE && key !== RUNTIME_CACHE)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationResponse(request, url));
    return;
  }

  if (PRIVATE_PAGES.test(url.pathname)) return;
  event.respondWith(assetResponse(request));
});

async function navigationResponse(request, url) {
  try {
    return await fetch(request);
  } catch {
    // Cached read-only pages (legal, offline) can be served as-is. Everything
    // else gets the branded offline page rather than a browser error.
    if (!PRIVATE_PAGES.test(url.pathname)) {
      const cached = await caches.match(request, {ignoreSearch: true});
      if (cached) return cached;
    }
    return (await caches.match(OFFLINE_URL)) ||
      new Response('You are offline. Reconnect to continue.', {
        status: 503,
        headers: {'Content-Type': 'text/plain; charset=utf-8'}
      });
  }
}

async function assetResponse(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      await cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request, {ignoreSearch: true});
    return cached || Response.error();
  }
}
