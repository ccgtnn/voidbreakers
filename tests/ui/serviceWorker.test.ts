import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

function worker() {
  const listeners: Record<string, (event: any) => void> = {};
  const entries = new Map<string, Response>();
  const key = (request: Request | string) => typeof request === 'string' ? request : request.url;
  const cache = {
    match: vi.fn(async (request: Request | string) => entries.get(key(request))?.clone()),
    put: vi.fn(async (request: Request | string, response: Response) => {
      entries.set(key(request), response.clone());
    }),
    addAll: vi.fn(async (requests: Request[]) => {
      for (const request of requests) entries.set(request.url, await fetch(request));
    }),
  };
  const caches = {
    open: vi.fn(async () => cache),
    keys: vi.fn(async () => ['voidbreakers-v0', 'voidbreakers-v1', 'voidbreakers-v2', 'voidbreakers-v3', 'voidbreakers-v4', 'another-app-v1']),
    delete: vi.fn(async (_key: string) => true),
  };
  const fetch = vi.fn(async (_request?: Request | string, _options?: RequestInit) => new Response('new deployment'));
  const self = {
    registration: { scope: 'https://example.com/voidbreakers/' },
    addEventListener: (name: string, listener: (event: any) => void) => { listeners[name] = listener; },
    skipWaiting: vi.fn(async () => {}), clients: { claim: vi.fn(async () => {}) },
  };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, caches, fetch, URL, Request, Response });
  function request(path: string, mode = 'cors', method = 'GET') {
    let result: Promise<Response> | undefined;
    listeners.fetch!({
      request: { url: `https://example.com${path}`, mode, method },
      respondWith: (response: Promise<Response>) => { result = response; },
    });
    return result;
  }
  async function lifecycle(name: string) {
    let pending: Promise<void> | undefined;
    listeners[name]!({ waitUntil: (promise: Promise<void>) => { pending = promise; } });
    await pending;
  }
  return { entries, cache, caches, fetch, self, request, lifecycle };
}

it('gets fresh navigation and index HTML, then falls back offline', async () => {
  const w = worker();
  await w.lifecycle('install');
  expect(w.entries.has('https://example.com/voidbreakers/index.html')).toBe(true);
  expect(w.self.skipWaiting).toHaveBeenCalledOnce();
  const index = 'https://example.com/voidbreakers/index.html';
  w.entries.set(index, new Response('old deployment'));
  expect(await (await w.request('/voidbreakers/index.html'))!.text()).toBe('new deployment');
  expect(w.fetch).toHaveBeenCalledWith(expect.anything(), { cache: 'no-store' });
  w.fetch.mockRejectedValueOnce(new Error('offline'));
  expect(await (await w.request('/voidbreakers/battle', 'navigate'))!.text()).toBe('new deployment');
  w.fetch.mockResolvedValueOnce(new Response('server error', { status: 503 }));
  expect(await (await w.request('/voidbreakers/index.html'))!.text()).toBe('new deployment');
});

it('caches static assets on first use and ignores other applications and writes', async () => {
  const w = worker();
  expect(await (await w.request('/voidbreakers/assets/app.js'))!.text()).toBe('new deployment');
  w.fetch.mockRejectedValue(new Error('offline'));
  expect(await (await w.request('/voidbreakers/assets/app.js'))!.text()).toBe('new deployment');
  expect(w.fetch).toHaveBeenCalledOnce();
  expect(w.request('/other-app/index.html', 'navigate')).toBeUndefined();
  expect(w.request('/voidbreakers/action', 'cors', 'POST')).toBeUndefined();
  expect(w.request('/voidbreakers/sw.js')).toBeUndefined();
});

it('removes only old game caches and claims clients', async () => {
  const w = worker();
  await w.lifecycle('activate');
  expect(w.caches.delete.mock.calls.map(([key]) => key)).toEqual(['voidbreakers-v0', 'voidbreakers-v1', 'voidbreakers-v2', 'voidbreakers-v3']);
  expect(w.self.clients.claim).toHaveBeenCalledOnce();
});

it('returns the online response even if cache storage is full', async () => {
  const w = worker();
  w.cache.put.mockRejectedValue(new Error('quota exceeded'));
  expect(await (await w.request('/voidbreakers/assets/app.js'))!.text()).toBe('new deployment');
});

it('uses a single latest HTML record for base, index and query navigations', async () => {
  const w = worker();
  for (const path of ['/voidbreakers/', '/voidbreakers/index.html', '/voidbreakers/?v=2',
    '/voidbreakers/index.html?v=3', '/voidbreakers/battle?q=4']) {
    w.fetch.mockResolvedValueOnce(new Response(path));
    await w.request(path, 'navigate');
    expect([...w.entries.keys()]).toEqual(['https://example.com/voidbreakers/index.html']);
    w.fetch.mockRejectedValueOnce(new Error('offline'));
    expect(await (await w.request('/voidbreakers/', 'navigate'))!.text()).toBe(path);
  }
});

it('precaches only in-base local JS/CSS and serves the shell and assets offline', async () => {
  const w = worker();
  w.fetch.mockResolvedValueOnce(new Response(`
    <script src="/voidbreakers/assets/app.js"></script>
    <link href='./assets/app.css?v=2' rel="stylesheet">
    <link href="https://example.com/voidbreakers/assets/app.js" rel="modulepreload">
    <script src="https://cdn.example.com/voidbreakers/other.js"></script>
    <script src="/other-app/app.js"></script><link href="./icons/icon.png">
    <script src="../escaped.js"></script>`));
  await w.lifecycle('install');
  expect(w.caches.open).toHaveBeenCalledWith('voidbreakers-v4');
  expect(w.cache.addAll.mock.calls[0]![0].map(r => r.url)).toEqual([
    'https://example.com/voidbreakers/assets/app.js',
    'https://example.com/voidbreakers/assets/app.css?v=2',
  ]);
  w.fetch.mockRejectedValue(new Error('offline'));
  expect(await (await w.request('/voidbreakers/?offline', 'navigate'))!.text()).toContain('<script');
  for (const asset of ['/voidbreakers/assets/app.js', '/voidbreakers/assets/app.css?v=2']) {
    expect(await (await w.request(asset))!.text()).toBe('new deployment');
  }
});


it.each(['effects.html', 'priest-discharge.html'])('keeps %s separate across direct entry, refresh, queries and offline visits', async page => {
  const w = worker();
  await w.lifecycle('install');
  const index = 'https://example.com/voidbreakers/index.html';
  const effects = `https://example.com/voidbreakers/${page}`;
  w.entries.set(index, new Response('game'));
  for (const path of [`/voidbreakers/${page}`, `/voidbreakers/${page}?v=2`]) {
    w.fetch.mockResolvedValueOnce(new Response('effects'));
    expect(await (await w.request(path, 'navigate'))!.text()).toBe('effects');
    expect(await w.entries.get(index)!.clone().text()).toBe('game');
    expect([...w.entries.keys()]).toEqual([index, effects]);
  }
  w.fetch.mockRejectedValue(new Error('offline'));
  expect(await (await w.request(`/voidbreakers/${page}`, 'navigate'))!.text()).toBe('effects');
  expect(await (await w.request('/voidbreakers/?offline', 'navigate'))!.text()).toBe('game');
  expect(await (await w.request(`/voidbreakers/${page}?v=3`))!.text()).toBe('effects');
});

it('never substitutes the game for an uncached effects page when offline or unavailable', async () => {
  const w = worker();
  await w.lifecycle('install');
  w.fetch.mockRejectedValueOnce(new Error('offline'));
  expect((await w.request('/voidbreakers/effects.html', 'navigate'))!.type).toBe('error');
  w.fetch.mockResolvedValueOnce(new Response('not deployed', { status: 404 }));
  expect((await w.request('/voidbreakers/effects.html'))!.type).toBe('error');
  expect(w.entries.has('https://example.com/voidbreakers/effects.html')).toBe(false);
});
