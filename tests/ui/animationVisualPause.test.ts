import { afterEach, expect, it, vi } from 'vitest';
import { createRenderer, h, nextTick, ssrContextKey } from 'vue';
import { createCardInstance, createMatchState } from '../../src/engine/index';
import type { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import AnimationLayer from '../../src/ui/components/AnimationLayer.vue';
import { timedAnimation } from './waapiFixture';

vi.mock('../../src/ui/game/store', async () => {
  const { createAnimationPlayback } = await import('../../src/ui/game/animationPlayback');
  const { createMatchState } = await import('../../src/engine/index');
  const state = createMatchState();
  const playback = createAnimationPlayback(state, () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
  return { testPlayback: playback, retainBoardMotion: playback.retainMotion, startVisualPhase: playback.startVisual,
    arriveAnimationItem: playback.arrive, animationArrived: playback.arrived, animationAfter: playback.after, animationStep: playback.step, animationPaused: playback.paused,
    match: { value: state }, shown: playback.shown, shownViewer: { value: 0 },
    reducedMotion: () => false, skipAnimations: playback.skip };
});
vi.mock('../../src/ui/components/MechanicEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/CastEffects.vue', () => ({ default: { render: () => null } }));
vi.mock('../../src/ui/components/StructureEffects.vue', () => ({ default: { render: () => null } }));
interface Host { parentElement?: Host; style: { setProperty: () => void } }
const node = (): Host => ({ style: { setProperty: () => {} } });
const renderer = createRenderer<Host, Host>({
  createElement: node, createText: node, createComment: node,
  insert: (child, parent) => { child.parentElement = parent; },
  remove: () => {}, setText: () => {}, setElementText: () => {}, patchProp: () => {},
  parentNode: child => child.parentElement ?? null, nextSibling: () => null,
});
afterEach(() => { expect(vi.getTimerCount()).toBe(0); vi.useRealTimers(); vi.unstubAllGlobals(); });
async function fixture(paused = false, duration = 570, unmountBeforeTick = false) {
  vi.useFakeTimers();
  const { testPlayback: playback } = await vi.importMock<{ testPlayback: ReturnType<typeof createAnimationPlayback> }>('../../src/ui/game/store');
  const state = createMatchState(), animations: ReturnType<typeof timedAnimation>[] = [];
  const steps = [{ kind: 'draw' as const, duration, items: [{ kind: 'draw' as const, delay: 120,
    event: { type: 'cardDrawn' as const, player: 0 as const, card: createCardInstance(1, 'neutral-01') } }] }];
  playback.startSteps(state, state, steps);
  if (paused) playback.pause();
  const box = () => ({ left: 0, top: 0, width: 100, height: 100 });
  const effect = { style: {}, getBoundingClientRect: box,
    animate: (_frames: Keyframe[], options: { duration: number; delay?: number }) => {
      const animation = timedAnimation(options.duration, options.delay); animations.push(animation); return animation;
    } };
  const scene = Object.assign(node(), { clientWidth: 100, clientHeight: 100, append: () => {},
    getBoundingClientRect: box,
    querySelector: (selector: string) => selector.startsWith('[data-cast=') ? null : effect });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '10', transform: 'none', width: '100' }));
  vi.stubGlobal('document', { createElement: () => ({ style: {}, remove: () => {} }) });
  const app = renderer.createApp({ ...AnimationLayer,
    render(this: { $: { setupState: { layer: Host | null } } }) {
      return h('div', { ref: element => { this.$.setupState.layer = element as unknown as Host | null; } });
    } });
  app.provide(ssrContextKey, {}); app.mount(scene);
  if (unmountBeforeTick) app.unmount();
  return { app, playback, animations, state, steps };
}
it.each([false, true])('pauses delayed WAAPI without restarting, created while paused=%s', async paused => {
  const { app, playback: p, animations } = await fixture(paused);
  await nextTick(); await nextTick();
  const animation = animations[0]!;
  expect(animations).toHaveLength(1);
  if (!paused) { vi.advanceTimersByTime(60); p.pause(); }
  const time = animation.currentTime;
  vi.advanceTimersByTime(5000);
  expect(animation.currentTime).toBe(time);
  expect(animation.cancel).not.toHaveBeenCalled();
  expect(p.busy.value).toBe(true);
  p.resume(); p.pause(); p.resume();
  vi.advanceTimersByTime(569 - time);
  expect(p.busy.value).toBe(true);
  expect(animation.currentTime).toBe(569);
  vi.advanceTimersByTime(1); await nextTick();
  expect(p.busy.value).toBe(false);
  expect(animation.cancel).toHaveBeenCalledOnce();
  app.unmount();
});
it('observes pause between scheduling the layer and creation after nextTick', async () => {
  const { app, playback: p, animations } = await fixture();
  p.pause(); await nextTick(); await nextTick();
  expect(animations[0]!.pause).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(5000);
  expect(animations[0]!.currentTime).toBe(0);
  app.unmount();
});
it('does not restart a finished short effect when the phase resumes', async () => {
  const { app, playback: p, animations } = await fixture(false, 1000);
  await nextTick(); await nextTick();
  vi.advanceTimersByTime(600);
  expect(animations[0]!.playState).toBe('finished');
  p.pause(); vi.advanceTimersByTime(5000); p.resume();
  expect(animations[0]!.pause).not.toHaveBeenCalled();
  expect(animations[0]!.play).not.toHaveBeenCalled();
  expect(animations[0]!.currentTime).toBe(570);
  app.unmount();
});
it.each(['skip', 'reset', 'startSteps', 'unmount'])('%s during pause cancels VFX and detaches old subscriptions', async action => {
  const { app, playback: p, animations, state, steps } = await fixture();
  await nextTick(); await nextTick(); p.pause();
  const old = animations[0]!;
  if (action === 'skip') p.skip();
  else if (action === 'reset') p.reset(state);
  else if (action === 'startSteps') p.startSteps(state, state, steps);
  else app.unmount();
  await nextTick(); await nextTick();
  expect(old.cancel).toHaveBeenCalledOnce();
  const plays = old.play.mock.calls.length;
  p.pause(); p.resume();
  expect(old.play.mock.calls.length).toBe(plays);
  if (action !== 'unmount') app.unmount();
});
it('unmount before nextTick prevents deferred creation', async () => {
  const { app, animations } = await fixture(true, 570, true); await nextTick(); await nextTick();
  expect(animations).toHaveLength(0);
});

it('defers an already queued arrival callback until resume and ignores it after disposal', async () => {
  const { app, playback: p, animations, steps } = await fixture();
  await nextTick(); await nextTick();
  const finish = animations[0]!.onfinish!;
  p.pause(); finish();
  expect(p.arrived.value).toEqual([]);
  p.resume();
  expect(p.arrived.value).toEqual([p.step.value!.items[0]]);
  app.unmount(); finish();
  expect(p.arrived.value).toEqual([]);
});
