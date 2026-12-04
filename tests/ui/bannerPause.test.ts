import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey, type ShallowRef } from 'vue';
import { createMatchState, type MatchState } from '../../src/engine/index';
import type { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import TurnBanner from '../../src/ui/components/TurnBanner.vue';

vi.mock('../../src/ui/game/store', async () => {
  const { shallowRef } = await import('vue');
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const playback = createAnimationPlayback(createMatchState());
  return { testPlayback: playback, shown: shallowRef(createMatchState()), animationBusy: playback.busy,
    animationStep: playback.step, animationPaused: playback.paused, botPlayer: { value: null }, mode: { value: 'hot-seat' }, reducedMotion: () => false };
});
const renderer = createRenderer<object, object>({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert: () => {}, remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: () => null, nextSibling: () => null,
});
afterEach(() => { expect(vi.getTimerCount()).toBe(0); vi.restoreAllMocks(); vi.useRealTimers(); });
async function fixture() {
  vi.useFakeTimers();
  const schedule = vi.spyOn(globalThis, 'setTimeout');
  const mocked = await vi.importMock<{
    testPlayback: ReturnType<typeof createAnimationPlayback>; shown: ShallowRef<MatchState>;
  }>('../../src/ui/game/store');
  const p = mocked.testPlayback, shown = mocked.shown as ShallowRef<MatchState>;
  const state = createMatchState(); p.reset(state); shown.value = state;
  let visible = false;
  const app = renderer.createApp({ ...TurnBanner,
    render(this: { $: { setupState: { visible: boolean } } }) {
      visible = this.$.setupState.visible; return h('div');
    } }, { handoff: false });
  app.provide(ssrContextKey, {}); app.mount({});
  shown.value = { ...state, turn: 1, pendingChoices: [] };
  await nextTick(); await nextTick();
  expect(visible).toBe(true);
  return { app, p, shown, state, visible: () => visible, stale: schedule.mock.calls[0]![0] as () => void };
}
it('keeps banner VFX alive on pause and hides it only after the remaining time', async () => {
  const { app, p, state, visible, stale } = await fixture();
  vi.advanceTimersByTime(100);
  p.startSteps(state, state, [{ kind: 'move', items: [], duration: 10000 }]); p.pause();
  stale();
  vi.advanceTimersByTime(10000); await nextTick();
  expect(visible()).toBe(true);
  p.resume(); p.pause(); p.resume();
  vi.advanceTimersByTime(1899); await nextTick();
  expect(visible()).toBe(true); // Default service speed .4: 800 / .4 = 2000 ms.
  vi.advanceTimersByTime(1); await nextTick();
  expect(visible()).toBe(false);
  app.unmount(); p.skip();
});
it.each(['skip', 'reset', 'unmount'])('%s cancels a paused banner timer and stale callbacks', async action => {
  const { app, p, state, shown, visible } = await fixture();
  p.startSteps(state, state, [{ kind: 'move', items: [], duration: 10000 }]); p.pause();
  if (action === 'reset') { shown.value = { ...state, pendingChoices: [{ kind: 'mulligan', player: 0 }] }; p.reset(state); await nextTick(); }
  else if (action === 'skip') p.skip();
  else app.unmount();
  p.skip(); vi.advanceTimersByTime(10000); await nextTick();
  if (action !== 'unmount') { expect(visible()).toBe(false); app.unmount(); }
});
it('scopes CSS pausing to the battle scene, including pseudo-elements', () => {
  vi.useFakeTimers();
  const css = readFileSync('src/ui/styles/animations.css', 'utf8');
  expect(css).toMatch(/\.battle-viewport \.battle-scene\[data-playback-paused\] \*,\s*\.battle-viewport \.battle-scene\[data-playback-paused\] \*::before,\s*\.battle-viewport \.battle-scene\[data-playback-paused\] \*::after\s*\{ animation-play-state: paused; \}/);
  expect(readFileSync('src/ui/components/BattleScreen.vue', 'utf8')).toContain(':data-playback-paused="animationPaused || undefined"');
});
