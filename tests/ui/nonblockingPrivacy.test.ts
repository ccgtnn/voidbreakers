import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, nextTick, ssrContextKey } from 'vue';
import BattleScreen from '../../src/ui/components/BattleScreen.vue';
import { act, animationBusy, goToMenu, match, shownViewer, viewer } from '../../src/ui/game/store';
import { humanPosition } from './nonblockingFixture';
import { setAllSpeeds } from './speedFixture';

const renderer = createRenderer<object, object>({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert: () => {}, remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: () => null, nextSibling: () => null,
});
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.unstubAllGlobals(); vi.useRealTimers(); });
it('reveals the next current hand only after playback, privacy handoff and Я готов', async () => {
  vi.useFakeTimers(); setAllSpeeds(1);
  vi.stubGlobal('window', { innerWidth: 1600, innerHeight: 900, matchMedia: () => ({ matches: false }),
    addEventListener: () => {}, removeEventListener: () => {} });
  const f = humanPosition(['warrior-08', 'warrior-08']);
  const app = renderer.createApp({ ...BattleScreen, render: () => null });
  app.provide(ssrContextKey, {});
  const vm = app.mount({}) as unknown as { $: { setupState: {
    handoff: boolean; sides: { id: number; side: string; hideHand: boolean }[];
  } } };
  const api = vm.$.setupState;
  expect(api.handoff).toBe(true); expect(api.sides.every(s => s.hideHand)).toBe(true);
  api.handoff = false;
  expect(f.play(0)).toBe(true); expect(f.play(1)).toBe(true);
  expect(act({ type: 'endTurn', player: f.player })).toBe(true);
  expect(viewer.value).not.toBe(shownViewer.value);
  expect(api.sides.find(s => s.side === 'player')!.id).toBe(f.player);
  vi.advanceTimersByTime(2000); await nextTick();
  expect(animationBusy.value).toBe(false); expect(api.handoff).toBe(true);
  expect(api.sides.every(s => s.hideHand)).toBe(true);
  expect(api.sides.find(s => s.side === 'player')!.id).toBe(match.value.activePlayer);
  api.handoff = false;
  expect(api.sides.find(s => s.side === 'player')!.hideHand).toBe(false);
  app.unmount(); expect(vi.getTimerCount()).toBe(0);
});
