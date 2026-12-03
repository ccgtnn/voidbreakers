import { uniformSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createAnimationSpeed, ANIMATION_SPEED_KEY } from '../../src/ui/game/animationSpeed';
import * as ai from '../../src/ai/index';
import { createBotRunner } from '../../src/ui/game/botRunner';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { ANIMATION_MS, motionFactor } from '../../src/ui/game/animationTiming';
import { structureStep } from '../../src/ui/game/structureSteps';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createCardInstance, createEffectApi, type MatchEvent } from '../../src/engine/index';
import { catalog } from '../../src/ui/game/catalog';
import { ready } from './animationFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each(Array.from({ length: 10 }, (_, i) => i + 1))('persists integer tick %s independently', tick => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value) });
  const settings = createAnimationSpeed();
  expect(settings.animationSpeeds.value).toEqual(uniformSpeeds(.4));
  settings.setAnimationSpeed('combat', tick);
  expect(JSON.parse(values.get(ANIMATION_SPEED_KEY)!)).toEqual({ ...uniformSpeeds(.4), combat: tick });
  expect(createAnimationSpeed().animationSpeeds.value).toEqual({ ...uniformSpeeds(.4), combat: tick });
});
it.each(['null', '"0.5"', '0', '2', '{}', 'broken', '[]'])('defaults invalid storage %s to .4', raw => {
  vi.stubGlobal('localStorage', { getItem: () => raw });
  expect(createAnimationSpeed().animationSpeeds.value).toEqual(uniformSpeeds(.4));
});
it('normalizes each group and ignores the legacy scalar key', () => {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'voidbreakers.animation-speed.v1' ? '1' : null });
  expect(createAnimationSpeed().animationSpeeds.value).toEqual(uniformSpeeds(.4));
  for (const invalid of [0, 11, 1.1, NaN, Infinity, '10', null, undefined]) {
    const settings = createAnimationSpeed({ load: () => ({ combat: 1, effects: invalid, service: 10 }), save: () => {} });
    expect(settings.animationSpeeds.value).toEqual({ combat: 1, effects: 4, choices: 4, service: 10 });
    settings.setAnimationSpeed('combat', invalid);
    expect(settings.animationSpeeds.value.combat).toBe(4);
  }
});
it('survives missing, denied and quota-limited storage', () => {
  vi.stubGlobal('localStorage', undefined);
  expect(createAnimationSpeed().animationSpeeds.value).toEqual(uniformSpeeds(.4));
  const settings = createAnimationSpeed({ load: () => { throw Error('denied'); },
    save: () => { throw Error('quota'); } });
  settings.setAnimationSpeed('choices', 1);
  expect(settings.animationSpeeds.value).toEqual({ ...uniformSpeeds(.4), choices: 1 });
});
it.each([[.1, 3000], [.4, 750], [1, 300]])('plays 300ms at %s in %sms', (speed, duration) => {
  const before = ready(), after = structuredClone(before);
  const playback = createAnimationPlayback(before, () => uniformSpeeds(speed));
  playback.startSteps(before, after, [{ kind: 'move', items: [], duration: 300 }]);
  expect(playback.step.value?.duration).toBe(duration);
  vi.advanceTimersByTime(duration - 1);
  expect(playback.shown.value).toBe(before);
  vi.advanceTimersByTime(1);
  expect(playback.shown.value).toBe(after);
  expect(vi.getTimerCount()).toBe(0);
});
it('defaults playback to .4 and snapshots speed for every phase', () => {
  const state = ready(), settings = createAnimationSpeed({ load: () => null, save: () => {} });
  const steps = [{ kind: 'move' as const, items: [], duration: 300 }];
  const defaultPlayback = createAnimationPlayback(state);
  defaultPlayback.startSteps(state, state, steps);
  expect(defaultPlayback.remaining()).toBe(750);
  defaultPlayback.skip();
  const playback = createAnimationPlayback(state, () => settings.animationSpeeds.value);
  playback.startSteps(state, state, [...steps, ...steps]);
  vi.advanceTimersByTime(100); settings.setAnimationSpeed('service', 1);
  vi.advanceTimersByTime(650);
  expect(playback.step.value).toMatchObject({ duration: 750, speed: .4 });
  vi.advanceTimersByTime(750);
  expect(playback.busy.value).toBe(false);
  playback.startSteps(state, state, steps);
  expect(playback.remaining()).toBe(3000);
  playback.reset(state);
  expect(vi.getTimerCount()).toBe(0);
});
it.each([false, true])('scales staggered draws and structure together, reduced=%s', reduced => {
  const before = ready(), after = structuredClone(before), events: MatchEvent[] = [];
  after.players[0].deck = Array.from({ length: 3 }, () => createCardInstance(after.nextInstanceId++, 'neutral-01'));
  createEffectApi(after, catalog, events).draw(0, 3);
  const draws = buildAnimationQueue(events, reduced);
  const deal = structureStep('mulliganDeal', { player: 0, faceUp: true, selected: [],
    cards: after.players[0].hand.slice(0, 3) }, reduced);
  const playback = createAnimationPlayback(before, () => uniformSpeeds(.5));
  playback.startSteps(before, after, [...draws, deal]);
  const step = playback.step.value!;
  const factor = motionFactor(reduced, .5);
  expect(step.items).toHaveLength(3);
  expect(step.items[2]).toMatchObject({ delay: ANIMATION_MS.drawStagger * 2 * factor });
  expect(step.duration).toBe((ANIMATION_MS.draw + ANIMATION_MS.drawStagger * 2) * factor);
  vi.advanceTimersByTime(step.duration);
  expect(playback.step.value?.duration).toBe(deal.duration / .5);
  vi.advanceTimersByTime(deal.duration / .5);
  expect(playback.shown.value).toBe(after);
  expect(vi.getTimerCount()).toBe(0);
  // The source queue can be reused: scaling does not mutate its delays or durations.
  expect(draws[0]!.duration).toBe(step.duration * .5);
});
it.each(['skip', 'reset'] as const)('%s clears the queue timers at every speed', method => {
  for (const speed of [.1, .4, 1]) {
    const state = ready(), playback = createAnimationPlayback(state, () => uniformSpeeds(speed));
    playback.startSteps(state, state, [{ kind: 'move', items: [], duration: 300 }]);
    vi.advanceTimersByTime(10);
    if (method === 'reset') playback.reset(state); else playback.skip();
    expect(playback.busy.value).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  }
});

it.each([[.1, 3000], [.4, 750], [1, 300]])('bot waits for actual completion at %s', (speed, duration) => {
  const state = ready(), playback = createAnimationPlayback(state, () => uniformSpeeds(speed));
  playback.startSteps(state, state, [{ kind: 'move', items: [], duration: 300 }]);
  vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'endTurn', player: 0 });
  const act = vi.fn(() => { expect(playback.busy.value).toBe(false); return true; });
  const runner = createBotRunner({ read: () => ({ state, bot: 0 }), catalog, act,
    error: () => undefined, isAnimating: () => playback.busy.value });
  runner.update();
  vi.advanceTimersByTime(duration + 699);
  expect(act).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(act).toHaveBeenCalledOnce();
  runner.stop(); playback.skip();
  expect(vi.getTimerCount()).toBe(0);
});
