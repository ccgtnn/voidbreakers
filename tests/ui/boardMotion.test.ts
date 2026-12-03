import * as ai from '../../src/ai/index';
import { createBotRunner } from '../../src/ui/game/botRunner';
import { catalog } from '../../src/ui/game/catalog';
import { ready } from './animationFixture';
import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, nextTick, ref } from 'vue';
import { useBoardMotion } from '../../src/ui/game/useBoardMotion';
import { animationBusy, goToMenu, newMatch, presentChoice, skipAnimations } from '../../src/ui/game/store';
import { playerSettings } from '../../src/ui/game/playerSettings';
import { setAllSpeeds } from './speedFixture';

const renderer = createRenderer<object, object>({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert: () => {}, remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: () => null, nextSibling: () => null,
});
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
async function fixture(reduced = false) {
  vi.useFakeTimers();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduced }) });
  setAllSpeeds(1); playerSettings.setAnimationSpeed('service', 1);
  newMatch('hot-seat'); presentChoice();
  // Changing settings before layout measures must not change this queue's FLIP speed.
  playerSettings.setAnimationSpeed('service', 10);
  let reads = 0;
  const durations: number[] = [], cancels = vi.fn();
  const token = {
    dataset: { token: 'one' }, getBoundingClientRect: () => ({ left: reads++ ? 0 : 100 }),
    animate: (_frames: Keyframe[], options: { duration: number }) => {
      durations.push(options.duration);
      const animation = { onfinish: undefined as (() => void) | undefined, oncancel: undefined as (() => void) | undefined,
        cancel: () => { clearTimeout(timer); cancels(); animation.oncancel?.(); } };
      // WAAPI completion can arrive later than the estimated duration.
      const timer = setTimeout(() => animation.onfinish?.(), options.duration + 25);
      return animation;
    },
  };
  const row = { querySelectorAll: () => [token], closest: () => ({ clientWidth: 100, getBoundingClientRect: () => ({ width: 100 }) }) };
  const ids = ref('one');
  const app = renderer.createApp({ setup() {
    useBoardMotion(ref(row as unknown as HTMLElement), () => ids.value);
    return () => null;
  } });
  app.mount({}); ids.value = 'one,two';
  await nextTick(); await nextTick();
  return { app, durations, cancels };
}
it.each([false, true])('holds the queue until actual FLIP finish, reduced=%s', async reduced => {
  const { app, durations } = await fixture(reduced);
  const duration = reduced ? 300 : 1500;
  expect(durations).toEqual([duration]);
  vi.advanceTimersByTime(duration);
  expect(animationBusy.value).toBe(true);
  vi.advanceTimersByTime(25);
  expect(animationBusy.value).toBe(false);
  app.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
it.each(['skip', 'reset', 'unmount'])('%s releases FLIP and leaves no timers', async action => {
  const { app, cancels } = await fixture();
  vi.advanceTimersByTime(600);
  if (action === 'skip') skipAnimations();
  else if (action === 'reset') goToMenu();
  else app.unmount();
  expect(animationBusy.value).toBe(false);
  expect(cancels).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  if (action !== 'unmount') app.unmount();
});

it('bot waits for FLIP completion before its unchanged pause', async () => {
  const { app } = await fixture();
  const state = ready();
  vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'endTurn', player: 0 });
  const act = vi.fn(() => true);
  const runner = createBotRunner({ read: () => ({ state, bot: 0 }), catalog, act,
    error: () => undefined, isAnimating: () => animationBusy.value });
  runner.update();
  vi.advanceTimersByTime(1500);
  expect(animationBusy.value).toBe(true);
  expect(act).not.toHaveBeenCalled();
  vi.advanceTimersByTime(749);
  expect(animationBusy.value).toBe(false);
  expect(act).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(act).toHaveBeenCalledOnce();
  runner.stop(); app.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
