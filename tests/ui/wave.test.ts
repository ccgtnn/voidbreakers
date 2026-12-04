import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { animateMechanics } from '../../src/ui/game/animateMechanics';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { characterNumbers } from '../../src/ui/game/feedback';
import { getMinionHealth, type PlayerId } from '../../src/engine/index';
import { play } from './animationFixture';
import { waveMatch, waveScene } from './waveFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each([{ players: [1], player: 0 }, { players: [0], player: 1 }, { players: [0, 1], player: 0 }])(
  'real mass spell affects halves $players from $player, with common contact', ({ players, player }) => {
    const { before, state, events, targets } = waveMatch(players as PlayerId[], 3, player as PlayerId);
    const playback = createAnimationPlayback(before, () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
    playback.start(before, state, events);
    vi.advanceTimersByTime(playback.step.value!.duration);
    const step = playback.step.value!, { scene, calls, halves } = waveScene(step);
    const stop = animateMechanics(scene, step, false);
    expect(step.duration).toBe(500);
    expect(step.items[0]).toMatchObject({ kind: 'wave', players });
    expect(calls.filter(c => c.name.startsWith('particle'))).toHaveLength(players.length * 6);
    for (const side of players) {
      expect(halves[side]!.style).toMatchObject({ left: '200px', top: side === 0 ? '500px' : '150px', width: '1400px', height: '350px' });
    }
    vi.advanceTimersByTime(299);
    expect(playback.visibleItems.value.map(i => i.kind)).toEqual(['wave']);
    vi.advanceTimersByTime(1);
    expect(playback.visibleItems.value.filter(i => i.kind === 'impact')).toHaveLength(targets.length);
    const visible = playback.visibleItems.value.map(i => i.event);
    expect(targets.every(target => characterNumbers(visible, target).length === 1)).toBe(true);
    const statuses = calls.filter(c => c.name.startsWith('status'));
    expect(statuses.every(c => c.delay === 300 && c.duration === 200 && c.frames[0]!.opacity === 0)).toBe(true);
    expect(Math.max(...calls.map(c => c.delay + c.duration))).toBe(500);
    stop(); playback.skip(); expect(vi.getTimerCount()).toBe(0);
  });
it.each([false, true].flatMap(reduced => [1, 4, 10].map(effects => ({ reduced, effects }))))(
  'effects snapshot $effects / reduced=$reduced governs the whole mixed wave', ({ reduced, effects }) => {
    const { before, state, events } = waveMatch();
    const settings = { combat: effects === 1 ? 10 : 1, effects, choices: 10, service: 10 };
    const playback = createAnimationPlayback(before, () => settings);
    const queue = buildAnimationQueue(events, reduced), source = JSON.stringify(queue);
    playback.startSteps(before, state, queue); settings.effects = 10;
    vi.advanceTimersByTime(playback.step.value!.duration);
    const step = playback.step.value!, { scene, calls } = waveScene(step);
    const stop = animateMechanics(scene, step, reduced);
    expect(step.duration).toBe((reduced ? 1000 : 5000) / effects);
    const contact = step.duration * .6;
    expect(calls.filter(c => c.name.startsWith('status')).every(c => c.delay === contact && c.duration + c.delay === step.duration)).toBe(true);
    if (reduced) expect(calls.every(c => c.frames.every(f => !('transform' in f)))).toBe(true);
    vi.advanceTimersByTime(contact - 1); expect(playback.visibleItems.value).toHaveLength(1);
    vi.advanceTimersByTime(1); expect(playback.visibleItems.value.filter(i => i.kind === 'freeze')).toHaveLength(3);
    expect(JSON.stringify(queue)).toBe(source);
    vi.advanceTimersByTime(step.duration - contact); expect(playback.busy.value).toBe(false);
    stop(); expect(vi.getTimerCount()).toBe(0);
  });
it('two real waves keep their 500ms windows, event order and deaths after the second contact', () => {
  const first = waveMatch([1]);
  // Give each minion exactly two health before two one-damage whirlwinds.
  for (const m of first.before.players[1].board) m.damage += getMinionHealth(m) - 2;
  const one = play(first.before, 'warrior-03'), two = play(one.state, 'warrior-03');
  const events = [...one.events, ...two.events], source = JSON.stringify(events);
  const queue = buildAnimationQueue(events);
  expect(queue.map(s => s.kind)).toEqual(['castShow', 'wave', 'castShow', 'wave', 'death', 'move']);
  expect(queue.filter(s => s.kind === 'wave').map(s => s.duration)).toEqual([500, 500]);
  const playback = createAnimationPlayback(first.before, () => ({ combat: 10, effects: 10, choices: 10, service: 10 }));
  playback.startSteps(first.before, two.state, queue);
  vi.advanceTimersByTime(400 + 500 + 400);
  expect(playback.step.value!.kind).toBe('wave');
  expect(playback.completed.value.filter(i => i.kind === 'impact')).toHaveLength(3);
  expect(playback.completed.value.some(i => i.kind === 'death')).toBe(false);
  vi.advanceTimersByTime(300); expect(playback.visibleItems.value.filter(i => i.kind === 'impact')).toHaveLength(3);
  vi.advanceTimersByTime(199); expect(playback.step.value!.kind).toBe('wave');
  vi.advanceTimersByTime(1); expect(playback.step.value!.kind).toBe('death');
  vi.runAllTimers(); expect(playback.shown.value).toBe(two.state);
  expect(JSON.stringify(events)).toBe(source); expect(vi.getTimerCount()).toBe(0);
});
it('fewer than three distinct characters remain non-wave; selected spells remain projectiles', () => {
  const small = waveMatch([1], 2);
  expect(buildAnimationQueue(small.events).some(s => s.kind === 'wave')).toBe(false);
  const targeted = play(small.before, 'mage-06', { target: small.targets[0]! });
  expect(buildAnimationQueue(targeted.events).map(s => s.kind)).toContain('projectile');
});
