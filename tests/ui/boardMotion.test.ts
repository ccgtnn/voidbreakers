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
import { timedAnimation } from './waapiFixture';
import { pauseAnimations, resumeAnimations } from '../../src/ui/game/store';

const renderer = createRenderer<object, object>({
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  insert: () => {}, remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: () => null, nextSibling: () => null,
});
afterEach(() => { goToMenu(); setAllSpeeds(.4); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
async function fixture(reduced = false, pauseBeforeTick = false) {
  vi.useFakeTimers();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduced }) });
  setAllSpeeds(1); playerSettings.setAnimationSpeed('service', 1);
  newMatch('hot-seat'); presentChoice();
  // Changing settings before layout measures must not change this queue's FLIP speed.
  playerSettings.setAnimationSpeed('service', 10);
  let reads = 0;
  const durations: number[] = [], cancels = vi.fn();
  const animations: ReturnType<typeof timedAnimation>[] = [];
  const token = {
    dataset: { token: 'one' }, getBoundingClientRect: () => ({ left: reads++ ? 0 : 100 }),
    animate: (_frames: Keyframe[], options: { duration: number }) => {
      durations.push(options.duration);
      // WAAPI completion can arrive later than the estimated duration.
      const animation = timedAnimation(options.duration + 25);
      animations.push(animation);
      animation.cancel.mockImplementation(() => { animation.pause(); cancels(); animation.oncancel?.(); });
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
  if (pauseBeforeTick) pauseAnimations();
  await nextTick(); await nextTick();
  return { app, durations, cancels, animations };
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

it.each([false, true])('preserves FLIP and holds during pause, created after nextTick=%s', async pauseBeforeTick => {
  const { app, animations } = await fixture(false, pauseBeforeTick);
  const animation = animations[0]!;
  if (!pauseBeforeTick) { vi.advanceTimersByTime(600); pauseAnimations(); }
  const time = animation.currentTime;
  vi.advanceTimersByTime(10000);
  expect(animation.currentTime).toBe(time);
  expect(animationBusy.value).toBe(true);
  expect(animation.cancel).not.toHaveBeenCalled();
  resumeAnimations(); pauseAnimations(); resumeAnimations();
  vi.advanceTimersByTime(1524 - time);
  expect(animationBusy.value).toBe(true);
  vi.advanceTimersByTime(1);
  expect(animationBusy.value).toBe(false);
  app.unmount(); expect(vi.getTimerCount()).toBe(0);
});

it('defers an already queued FLIP finish until resume without leaving a playback timer', async () => {
  const { app, animations } = await fixture();
  vi.advanceTimersByTime(1500); pauseAnimations();
  animations[0]!.onfinish?.();
  expect(animationBusy.value).toBe(true);
  resumeAnimations();
  expect(animationBusy.value).toBe(false);
  app.unmount(); expect(vi.getTimerCount()).toBe(0);
});

it.each(['skip', 'reset', 'unmount'])('%s while paused cancels FLIP and ignores late finish', async action => {
  const { app, animations, cancels } = await fixture();
  const lateFinish = animations[0]!.onfinish;
  vi.advanceTimersByTime(600);
  pauseAnimations();
  if (action === 'skip') skipAnimations();
  else if (action === 'reset') goToMenu();
  else app.unmount();
  lateFinish?.(); resumeAnimations();
  expect(cancels).toHaveBeenCalledOnce();
  if (action !== 'unmount') app.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
