import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { animateMechanics } from '../../src/ui/game/animateMechanics';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createCardInstance, type MatchEvent, type PlayerId } from '../../src/engine/index';
import type { SpellElement } from '../../src/ui/game/vfx';
import { ready } from './animationFixture';
import { projectileScene } from './projectileFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
function events(player: PlayerId = 0, kind: 'hero' | 'minion' = 'hero', targetPlayer: PlayerId = (1 - player) as PlayerId): MatchEvent[] {
  const target = kind === 'hero' ? { kind, player: targetPlayer }
    : { kind, player: targetPlayer, instanceId: 42 };
  return [{ type: 'cardPlayed', player, card: createCardInstance(1, 'mage-06'), target },
    { type: 'healed', target, amount: 2 }];
}
const positions = ([0, 1] as const).flatMap(player => ([0, 1] as const).flatMap(targetPlayer =>
    (['hero', 'minion'] as const).flatMap(kind =>
      [[1920, 1080], [840, 360]].map(viewport => ({ player, targetPlayer, kind, viewport })))));
it.each(positions)('source and contact use scene coordinates: $player → $targetPlayer / $kind / $viewport', ({ player, targetPlayer, kind, viewport }) => {
  const state = ready(), playback = createAnimationPlayback(state, () => ({ effects: 10, combat: 10, choices: 10, service: 10 }));
  playback.start(state, state, events(player, kind, targetPlayer));
  vi.advanceTimersByTime(playback.step.value!.duration); // cast reveal
  const { scene, calls, effect, contact, origin, target } = projectileScene(player, kind, viewport, targetPlayer);
  const stop = animateMechanics(scene, playback.step.value!, false);
  expect(effect.style.left).toBe(`${origin.x - 14}px`);
  expect(effect.style.top).toBe(`${origin.y - 14}px`);
  expect(contact.style.left).toBe(`${target.x - origin.x}px`);
  expect(contact.style.top).toBe(`${target.y - origin.y}px`);
  const flight = calls.find(c => c.name === 'flight')!.frames;
  expect(flight.find(f => f.offset === .84)).toMatchObject({ opacity: 1,
    transform: `translate(${target.x - origin.x}px,${target.y - origin.y}px) scale(1)` });
  expect(calls.find(c => c.name === 'charge')!.frames.some(f => f.offset === .18 && f.opacity === .75)).toBe(true);
  expect(calls.every(c => c.duration === 350)).toBe(true);
  vi.advanceTimersByTime(349); expect(playback.step.value!.kind).toBe('projectile');
  vi.advanceTimersByTime(1); expect(playback.step.value).toMatchObject({ kind: 'impact', duration: 500 });
  stop(); playback.skip();
  expect(vi.getTimerCount()).toBe(0);
});
it.each([1, 4, 10])('keeps effects speed snapshot %s separate from combat and cancels all handles', effects => {
  const state = ready(), speeds = { effects, combat: 1, choices: 10, service: 10 };
  const playback = createAnimationPlayback(state, () => speeds);
  playback.start(state, state, events());
  speeds.effects = 10;
  vi.advanceTimersByTime(playback.step.value!.duration);
  const step = playback.step.value!, { scene, calls } = projectileScene();
  const stop = animateMechanics(scene, step, false);
  expect(step.duration).toBe(3500 / effects);
  expect(calls).toHaveLength(7);
  expect(calls.every(c => c.duration === step.duration)).toBe(true);
  vi.advanceTimersByTime(step.duration);
  expect(playback.step.value).toMatchObject({ kind: 'impact', speed: .1, duration: 5000 });
  playback.reset(state); stop(); stop();
  expect(calls.every(c => c.cancel.mock.calls.length === 2)).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});
it.each((['frost', 'arcane', 'fire', 'shadow', 'heal', 'physical', 'armor'] as SpellElement[])
  .flatMap(element => [1, 10].map(effects => ({ element, effects }))))(
  '$element / $effects stays inside projectile interval and reduced motion is a stationary recipient mark', ({ element, effects }) => {
    const state = ready(), playback = createAnimationPlayback(state, () => ({ effects, combat: 10, choices: 10, service: 10 }));
    playback.start(state, state, events(), true);
    vi.advanceTimersByTime(playback.step.value!.duration);
    const step = playback.step.value!;
    const item = step.items[0]!;
    if (item.kind !== 'projectile') throw new Error('Missing projectile');
    item.element = element;
    const { scene, calls, effect, target } = projectileScene();
    const stop = animateMechanics(scene, step, true);
    expect(step.duration).toBe(700 / effects);
    expect(effect.style.left).toBe(`${target.x - 14}px`);
    expect(effect.style.top).toBe(`${target.y - 14}px`);
    expect(calls.every(c => c.frames.every(f => !('transform' in f)))).toBe(true);
    expect(calls.filter(c => c.frames.some(f => Number(f.opacity) > 0)).map(c => c.name)).toEqual(['charge']);
    stop(); playback.skip(); expect(vi.getTimerCount()).toBe(0);
  });
it.each(['fire', 'heal', 'shadow', 'armor', 'physical', 'arcane', 'frost'] as SpellElement[])(
  '%s uses bounded contact particles; fire and heal rise without recipient recoil', element => {
    const step = buildAnimationQueue(events()).find(s => s.kind === 'projectile')!;
    const item = step.items[0]!;
    if (item.kind !== 'projectile') throw new Error('Missing projectile');
    item.element = element;
    const { scene, calls } = projectileScene();
    const stop = animateMechanics(scene, step, false);
    const particles = calls.filter(c => c.name.startsWith('particle'));
    expect(particles).toHaveLength(4);
    expect(particles.every(c => c.frames.find(f => f.offset === .84)?.opacity === 0)).toBe(true);
    if (element === 'fire' || element === 'heal') {
      expect(particles.every(c => /px,-\d/.test(String(c.frames.at(-1)!.transform)))).toBe(true);
    }
    expect(calls.some(c => c.name === 'effect')).toBe(false);
    stop(); expect(vi.getTimerCount()).toBe(0);
  });
