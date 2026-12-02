const CACHE_PREFIX = 'voidbreakers-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const base = new URL(self.registration.scope);
const indexUrl = new URL('index.html', base).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([base.href, indexUrl].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function remember(request, response) {
  if (response.ok && response.type !== 'opaque') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    } catch { /* Storage limits must not prevent online play. */ }
  }
  return response;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (!response.ok) throw new Error('Navigation failed');
    return await remember(request, response);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(request) || await cache.match(indexUrl) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  return await cache.match(request) || remember(request, await fetch(request));
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== base.origin ||
      !url.pathname.startsWith(base.pathname) || url.pathname === new URL('sw.js', base).pathname) return;
  const isPage = request.mode === 'navigate' || url.pathname === new URL(indexUrl).pathname ||
    url.pathname === base.pathname;
  event.respondWith(isPage ? networkFirst(request) : cacheFirst(request));
});
