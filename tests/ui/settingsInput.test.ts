import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import * as engine from '../../src/engine/index';
import * as store from '../../src/ui/game/store';
import { provideControls } from '../../src/ui/game/controls';
import { usePointer } from '../../src/ui/game/usePointer';
import { setSettingsOpen } from '../../src/ui/game/settingsPanelState';
import { turnExpired } from '../../src/ui/game/turnTimerState';
import { settingsRenderer, startSettingsMatch } from './settingsFixture';

vi.mock('../../src/ui/game/pointerGeometry', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/ui/game/pointerGeometry')>(),
  geometry: () => ({ point: (x: number, y: number) => ({ x, y }), center: () => ({ x: 0, y: 0 }),
    zone: () => ({ kind: 'above', target: { kind: 'hero', player: 1 } }) }),
}));
class HostElement {
  dataset: Record<string, string> = {};
  listeners = new Map<string, (event: unknown) => void>();
  captured = false; clientWidth = 100;
  addEventListener(name: string, callback: (event: unknown) => void) { this.listeners.set(name, callback); }
  removeEventListener(name: string) { this.listeners.delete(name); }
  closest(selector: string) { return selector === '[data-input], [data-preview-id]' ? this : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  querySelector() { return null; }
  setAttribute() {} removeAttribute() {}
  setPointerCapture() { this.captured = true; }
  hasPointerCapture() { return this.captured; }
  releasePointerCapture() { this.captured = false; }
}
beforeEach(() => { vi.useFakeTimers(); startSettingsMatch(); });
afterEach(() => { store.goToMenu(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
function fixture() {
  const scene = new HostElement(), windowHost = new HostElement(), source = new HostElement();
  source.dataset.input = JSON.stringify({ kind: 'card', instanceId: 42 });
  vi.stubGlobal('Element', HostElement); vi.stubGlobal('window', windowHost);
  const action = { type: 'playCard', player: 0, instanceId: 42, target: { kind: 'hero', player: 1 } } as const;
  vi.spyOn(store.actions, 'value', 'get').mockReturnValue([action]);
  let controls!: ReturnType<typeof provideControls>, pointer!: ReturnType<typeof usePointer>;
  const Child = defineComponent({ setup() {
    pointer = usePointer(ref(scene as unknown as HTMLElement)); return () => null;
  } });
  const app = settingsRenderer.createApp({ setup() { controls = provideControls(ref(false)); return () => h(Child); } });
  app.mount({});
  const event = { isPrimary: true, pointerId: 1, pointerType: 'touch', button: 0, clientX: 0, clientY: 0,
    target: source, cancelable: true, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), detail: 1 };
  return { app, controls, pointer, scene, windowHost, event, action };
}
it.each([false, true])('blocks a late pointerup and its click, settings already closed=%s', closed => {
  const f = fixture(), send = vi.spyOn(store, 'act');
  f.scene.listeners.get('pointerdown')!(f.event);
  f.windowHost.listeners.get('pointermove')!({ ...f.event, clientX: 20 });
  expect(f.pointer.drag.value.kind).toBe('dragging');
  setSettingsOpen(true);
  expect(f.pointer.drag.value.kind).toBe('idle'); expect(f.controls.selection.value.kind).toBe('idle');
  expect(f.scene.captured).toBe(false);
  if (closed) setSettingsOpen(false);
  f.windowHost.listeners.get('pointerup')!(f.event);
  f.scene.listeners.get('click')!(f.event);
  expect(f.event.stopImmediatePropagation).toHaveBeenCalled(); expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000); expect(f.pointer.preview.value).toBeUndefined();
  f.app.unmount(); expect(vi.getTimerCount()).toBe(0);
});
it('blocks keyboard controls, direct actions and timeout dispatch while the panel is open', () => {
  const f = fixture(), dispatch = vi.spyOn(engine, 'dispatch');
  f.controls.selection.value = { kind: 'card', instanceId: 42 };
  setSettingsOpen(true);
  f.controls.input({ kind: 'card', instanceId: 42 });
  f.controls.apply({ selection: { kind: 'idle' }, action: f.action });
  f.windowHost.listeners.get('keydown')!({ key: 'Escape' });
  expect(store.act({ type: 'endTurn', player: store.match.value.activePlayer })).toBe(false);
  turnExpired.value = true;
  expect(store.actOnTimeout({ type: 'endTurn', player: store.match.value.activePlayer })).toBe(false);
  expect(dispatch).not.toHaveBeenCalled(); expect(f.controls.selection.value.kind).toBe('idle');
  f.scene.listeners.get('pointerdown')!(f.event);
  expect(vi.getTimerCount()).toBe(0);
  f.app.unmount(); expect(f.windowHost.listeners.size).toBe(0);
});
it('makes the entire scene inert, including hot-seat overlays and sandbox controls', () => {
  expect(readFileSync('src/ui/components/BattleScreen.vue', 'utf8')).toContain(':inert="settingsOpen"');
});
