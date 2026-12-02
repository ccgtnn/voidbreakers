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
    addAll: vi.fn(async (_requests: Request[]) => {}),
  };
  const caches = {
    open: vi.fn(async () => cache),
    keys: vi.fn(async () => ['voidbreakers-v0', 'voidbreakers-v1', 'another-app-v1']),
    delete: vi.fn(async () => true),
  };
  const fetch = vi.fn(async () => new Response('new deployment'));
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
  expect(w.cache.addAll.mock.calls[0]![0].map((request: Request) => request.url)).toEqual([
    'https://example.com/voidbreakers/', 'https://example.com/voidbreakers/index.html',
  ]);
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
  expect(w.caches.delete).toHaveBeenCalledExactlyOnceWith('voidbreakers-v0');
  expect(w.self.clients.claim).toHaveBeenCalledOnce();
});

it('returns the online response even if cache storage is full', async () => {
  const w = worker();
  w.cache.put.mockRejectedValue(new Error('quota exceeded'));
  expect(await (await w.request('/voidbreakers/assets/app.js'))!.text()).toBe('new deployment');
});
