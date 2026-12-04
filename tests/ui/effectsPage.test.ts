import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, ssrContextKey } from 'vue';
import EffectsPage from '../../src/ui/sandbox/EffectsPage.vue';

const boots = vi.hoisted(() => ({ apps: [] as { mount: ReturnType<typeof vi.fn>; unmount: ReturnType<typeof vi.fn> }[] }));
vi.mock('vue', async original => ({ ...await original<typeof import('vue')>(), createApp: vi.fn(() => {
  const app = { mount: vi.fn(), unmount: vi.fn() }; boots.apps.push(app); return app;
}) }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('directly boots the page, updates its worker, unmounts on exit and remounts after bfcache restore', async () => {
  const listeners = new Map<string, (event?: { persisted: boolean }) => void>();
  const register = vi.fn().mockResolvedValue({});
  vi.stubEnv('PROD', true); vi.stubEnv('BASE_URL', '/voidbreakers/');
  vi.stubGlobal('navigator', { serviceWorker: { register } });
  vi.stubGlobal('window', { addEventListener: (name: string, listener: () => void) => listeners.set(name, listener) });
  await import('../../src/ui/sandbox/main');
  expect(boots.apps[0]!.mount).toHaveBeenCalledExactlyOnceWith('#app');
  listeners.get('load')!();
  expect(register).toHaveBeenCalledExactlyOnceWith('/voidbreakers/sw.js', { scope: '/voidbreakers/' });
  listeners.get('pageshow')!({ persisted: false });
  expect(boots.apps).toHaveLength(1);
  listeners.get('pagehide')!();
  expect(boots.apps[0]!.unmount).toHaveBeenCalledOnce();
  listeners.get('pageshow')!({ persisted: true });
  expect(boots.apps[1]!.mount).toHaveBeenCalledExactlyOnceWith('#app');
  listeners.get('pagehide')!();
  expect(boots.apps[1]!.unmount).toHaveBeenCalledOnce();
});

it('returns to the real game root under BASE_URL', () => {
  const assign = vi.fn(); vi.stubEnv('BASE_URL', '/voidbreakers/');
  vi.stubGlobal('window', { location: { assign } });
  const renderer = createRenderer<object, object>({
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    insert() {}, remove() {}, setText() {}, setElementText() {}, patchProp() {},
    parentNode: () => null, nextSibling: () => null,
  });
  let menu: () => void = () => { throw new Error('Missing page setup'); };
  const app = renderer.createApp({ ...EffectsPage, render(this: { $: { setupState: { menu: () => void } } }) {
    menu = this.$.setupState.menu; return h('main');
  } });
  app.provide(ssrContextKey, {}); app.mount({});
  menu(); expect(assign).toHaveBeenCalledExactlyOnceWith('/voidbreakers/');
  app.unmount();
});
