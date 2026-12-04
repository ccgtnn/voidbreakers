import { uniformSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { animateCast } from '../../src/ui/game/animateCast';
import { animateMechanics } from '../../src/ui/game/animateMechanics';
import { animateStructure } from '../../src/ui/game/animateStructure';
import { animateStep } from '../../src/ui/game/animateStep';
import { waveMatch, waveScene } from './waveFixture';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { structureStep } from '../../src/ui/game/structureSteps';
import { createCardInstance, createEffectApi, type MatchEvent } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { play, ready, summon } from './animationFixture';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '10', transform: 'none', width: '100' }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each(['cast', 'structure', 'wave'])('exposes every nested %s Animation to its existing layer owner', kind => {
  const state = ready(), animations: Animation[] = [];
  const step = kind === 'structure' ? structureStep('mulliganDeal', { player: 0, faceUp: true,
    selected: [], choice: 'mulligan', cards: [{ cardId: 'neutral-01' }] }, false)
    : buildAnimationQueue(kind === 'wave' ? waveMatch().events
      : play(state, 'mage-06', { target: { kind: 'hero', player: 1 } }).events, false, { bot: 0, viewer: 1 })[0]!;
  const { scene, calls } = kind === 'wave' ? waveScene(step) : sceneFixture();
  const stop = animateStep(scene, step, false, animations);
  expect(animations.length).toBeGreaterThan(0);
  expect(animations).toHaveLength(calls.length);
  const cancellations = animations.map(animation => vi.spyOn(animation, 'cancel'));
  stop();
  cancellations.forEach(cancel => expect(cancel).toHaveBeenCalledOnce());
  expect(vi.getTimerCount()).toBe(0);
});
function sceneFixture() {
  const calls: { frames: Keyframe[]; duration: number; delay: number }[] = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const node = {
    style: {}, offsetWidth: 100,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    querySelector: () => null, querySelectorAll: () => [], remove: () => {},
    animate: (frames: Keyframe[], options: { duration: number; delay?: number }) => {
      calls.push({ frames, duration: options.duration, delay: options.delay ?? 0 });
      const timer = setTimeout(() => timers.delete(timer), options.duration + (options.delay ?? 0));
      timers.add(timer);
      return { cancel: () => { clearTimeout(timer); timers.delete(timer); } };
    },
  };
  const scene = { ...node, clientWidth: 100, clientHeight: 100,
    append: () => {}, querySelector: (selector: string) => selector === '[data-historical-choice]'
      ? { ...node, querySelectorAll: () => [node, node, node] } : node, querySelectorAll: () => [node, node, node] };
  vi.stubGlobal('document', { createElement: () => node });
  return { scene: scene as unknown as HTMLElement, calls };
}
it.each([.5, .4, 1])('VFX reveal and cancellation use queue speed %s', speed => {
  const state = ready(), result = play(state, 'mage-06', { target: { kind: 'hero', player: 1 } });
  const playback = createAnimationPlayback(state, () => uniformSpeeds(speed));
  playback.start(state, result.state, result.events, false, { viewer: 1, bot: 0 });
  const { scene, calls } = sceneFixture();
  const stop = animateCast(scene, playback.step.value!, false);
  expect(calls[0]!.duration).toBeCloseTo(playback.step.value!.duration);
  playback.skip(); stop();
  expect(vi.getTimerCount()).toBe(0);
});
it.each([false, true])('draw flights finish with the queue, reduced=%s', reduced => {
  const state = ready(), events: MatchEvent[] = [];
  state.players[0].deck = Array.from({ length: 3 }, () => createCardInstance(state.nextInstanceId++, 'neutral-01'));
  createEffectApi(state, catalog, events).draw(0, 3);
  const playback = createAnimationPlayback(state, () => uniformSpeeds(.5));
  playback.startSteps(state, state, buildAnimationQueue(events, reduced));
  const { scene, calls } = sceneFixture();
  const step = playback.step.value!, stop = animateMechanics(scene, step, reduced);
  expect(calls.map(c => c.delay)).toEqual(reduced ? [0, 48, 96] : [0, 240, 480]);
  expect(Math.max(...calls.map(c => c.duration + c.delay))).toBe(step.duration);
  if (reduced) expect(calls.every(c => c.frames.every(f => !('transform' in f)))).toBe(true);
  vi.advanceTimersByTime(step.duration);
  expect(playback.busy.value).toBe(false);
  stop(); expect(vi.getTimerCount()).toBe(0);
});
it.each([false, true])('composite deal uses the same duration and stagger, reduced=%s', reduced => {
  const state = ready(), playback = createAnimationPlayback(state, () => uniformSpeeds(.4));
  playback.startSteps(state, state, [structureStep('mulliganDeal', { player: 0, faceUp: true,
    selected: [], choice: 'mulligan', cards: [{ cardId: 'neutral-01' }, { cardId: 'neutral-01' }, { cardId: 'neutral-01' }] }, reduced)]);
  const { scene, calls } = sceneFixture(), step = playback.step.value!;
  const stop = animateStructure(scene, step, reduced);
  expect(Math.max(...calls.map(c => c.duration + c.delay))).toBeCloseTo(step.duration);
  if (reduced) expect(calls.every(c => c.frames.every(f => !('transform' in f)))).toBe(true);
  playback.reset(state); stop();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([false, true])('mixed wave WAAPI uses effects speed for impacts and statuses, reduced=%s', reduced => {
  const state = ready();
  for (let i = 0; i < 3; i++) summon(state, 1, 'neutral-18');
  const result = play(state, 'mage-14');
  const playback = createAnimationPlayback(state, () => ({ combat: 1, effects: 10, choices: 4, service: 1 }));
  playback.start(state, result.state, result.events, reduced);
  const { scene, calls } = sceneFixture(), step = playback.step.value!;
  const stop = animateMechanics(scene, step, reduced);
  expect(step).toMatchObject({ kind: 'wave', speed: 1, duration: reduced ? 100 : 500 });
  expect(calls.some(c => c.duration === (reduced ? 40 : 200))).toBe(true);
  expect(Math.max(...calls.map(c => c.duration + c.delay))).toBe(step.duration);
  vi.advanceTimersByTime(step.duration);
  expect(playback.busy.value).toBe(false);
  stop(); expect(vi.getTimerCount()).toBe(0);
});
