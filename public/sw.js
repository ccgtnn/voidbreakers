const CACHE_PREFIX = 'voidbreakers-';
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const base = new URL(self.registration.scope);
const indexUrl = new URL('index.html', base).href;
const effectsUrl = new URL('effects.html', base).href;
const dischargeUrl = new URL('priest-discharge.html', base).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const response = await fetch(new Request(indexUrl, { cache: 'reload' }));
    if (!response.ok) throw new Error('App shell unavailable');
    const html = await response.clone().text();
    await cache.put(indexUrl, response);
    const assets = new Set();
    // Built HTML has quoted src/href attributes; no DOM APIs exist in a worker.
    for (const match of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
      const url = new URL(match[1], indexUrl);
      if (url.origin === base.origin && url.pathname.startsWith(base.pathname) &&
          /\.(?:js|css)$/i.test(url.pathname)) assets.add(url.href);
    }
    await cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })));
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

async function networkFirst(request, pageUrl) {
  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (!response.ok) throw new Error('Navigation failed');
    return await remember(pageUrl, response);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    return await cache.match(pageUrl) || Response.error();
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
  const pageUrl = url.pathname === new URL(dischargeUrl).pathname ? dischargeUrl
    : url.pathname === new URL(effectsUrl).pathname ? effectsUrl : indexUrl;
  const isPage = request.mode === 'navigate' || url.pathname === new URL(pageUrl).pathname ||
    url.pathname === base.pathname;
  event.respondWith(isPage ? networkFirst(request, pageUrl) : cacheFirst(request));
});
