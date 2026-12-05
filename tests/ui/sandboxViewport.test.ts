import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import BattleScreen from '../../src/ui/components/BattleScreen.vue';
vi.mock('../../src/ui/game/useBattleTimer', () => ({ useBattleTimer: () => ({ value: { phase: 'hidden', fraction: 0 } }) }));
afterEach(() => vi.unstubAllGlobals());
async function mount(sandbox: boolean, width: number, height: number, touch = false) {
  const styles = new Map<string, string>(), listeners = new Map<string, () => void>();
  const observe = vi.fn(), disconnect = vi.fn(); let resized!: () => void;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resized = callback; }
    observe = observe; disconnect = disconnect;
  });
  vi.stubGlobal('window', { innerWidth: touch ? 390 : 1920, innerHeight: touch ? 844 : 1080,
    matchMedia: () => ({ matches: touch }), addEventListener: (key: string, fn: () => void) => listeners.set(key, fn),
    removeEventListener: (key: string) => listeners.delete(key) });
  type Host = { parent?: Host; clientWidth: number; clientHeight: number; style: { setProperty: (key: string, value: string) => void } };
  const node = (): Host => ({ clientWidth: width, clientHeight: height, style: { setProperty: (key, value) => styles.set(key, value) } });
  const renderer = createRenderer<Host, Host>({ createElement: node, createText: node, createComment: node,
    insert: (child, parent) => { child.parent = parent; }, remove() {}, setText() {}, setElementText() {}, patchProp() {},
    parentNode: node => node.parent ?? null, nextSibling: () => null });
  let controls!: { viewport: Host; scene: Host; showRotationOverlay: boolean };
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (key: string) => key === '--scene-width' ? (touch ? '2520' : '1920') : '1080' }));
  const app = renderer.createApp({ ...BattleScreen, render(this: { $: { setupState: typeof controls } }) {
    controls = this.$.setupState;
    return h('main', { ref: value => { controls.viewport = value as unknown as Host; } }, [
      h('div', { ref: value => { controls.scene = value as unknown as Host; } }),
    ]);
  } }, { sandbox });
  app.provide(ssrContextKey, {}); app.mount(node()); await nextTick(); await nextTick();
  return { app, controls, styles, resized: () => resized(), observe, disconnect, listeners };
}
it.each([[1240, 880], [1920, 1000], [390, 300], [844, 140]])('fits only sandbox container %s×%s and reacts to released panel space', async (width, height) => {
  const f = await mount(true, width, height, width < 900), sw = width < 900 ? 2520 : 1920;
  const scale = () => Number(f.styles.get('--scene-scale'));
  expect(scale()).toBeCloseTo(Math.min(width / sw, height / 1080));
  expect(scale() * sw).toBeLessThanOrEqual(width); expect(scale() * 1080).toBeLessThanOrEqual(height);
  expect(f.observe).toHaveBeenCalledWith(f.controls.viewport);
  expect(f.controls.showRotationOverlay).toBe(false);
  f.controls.viewport.clientWidth += 328; f.controls.viewport.clientHeight += 200;
  f.resized(); await nextTick();
  expect(scale()).toBeCloseTo(Math.min((width + 328) / sw, (height + 200) / 1080));
  const late = f.resized; f.app.unmount();
  expect(f.disconnect).toHaveBeenCalledOnce(); expect(f.listeners.size).toBe(0);
  const previous = scale(); late(); await nextTick(); expect(scale()).toBe(previous);
});
it('ordinary match still scales to the window, without a container observer', async () => {
  const f = await mount(false, 800, 400);
  expect(Number(f.styles.get('--scene-scale'))).toBe(1);
  expect(f.observe).not.toHaveBeenCalled(); f.app.unmount(); expect(f.listeners.size).toBe(0);
});
