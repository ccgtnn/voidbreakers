import { afterEach, expect, it, vi } from 'vitest';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { play, ready, summon } from './animationFixture';
import { projectBoardTokens } from '../../src/ui/game/boardTokens';
import { uniformSpeeds } from './speedFixture';

afterEach(() => vi.useRealTimers());
it.each([false, true])('lands a real targeted battlecry before aiming and healing, bot=%s', bot => {
  const before = ready(); before.players[0].hero.damage = 5;
  const target = { kind: 'hero' as const, player: 0 as const };
  const result = play(before, 'neutral-12', { target });
  const events = structuredClone(result.events);
  const queue = buildAnimationQueue(result.events, false, { before, after: result.state, viewer: bot ? 1 : 0, bot: bot ? 0 : 1 });
  expect(queue.map(s => s.kind)).toEqual([...(bot ? ['castShow'] : []), 'summon', 'battlecryAim', 'impact']);
  expect(queue.at(-2)?.items[0]).toMatchObject({ source: { kind: 'minion', player: 0,
    instanceId: before.players[0].hand[0]!.instanceId }, event: { type: 'cardPlayed', target } });
  expect(result.events).toEqual(events);
});
it('holds the landing boundary until actual FLIP completion', () => {
  vi.useFakeTimers();
  const before = ready(); before.players[0].hero.damage = 5;
  const result = play(before, 'neutral-12', { target: { kind: 'hero', player: 0 } });
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, result.state, result.events);
  const release = playback.retainMotion();
  vi.advanceTimersByTime(451);
  expect(playback.step.value?.kind).toBe('summon');
  release();
  expect(playback.step.value?.kind).toBe('battlecryAim');
  playback.skip();
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['neutral-03', 'neutral-14'])('keeps the event target of %s even when it dies later', id => {
  const before = ready(), target = summon(before, 1, 'neutral-18');
  const result = play(before, id, { target });
  const queue = buildAnimationQueue(result.events);
  expect(queue.map(s => s.kind)).toEqual(id === 'neutral-14'
    ? ['summon', 'battlecryAim', 'death', 'move'] : ['summon', 'battlecryAim', 'freeze']);
  expect(queue[1]?.items[0]).toMatchObject({ event: { target } });
  const visuals = queue.flatMap(s => s.items).filter(i => i.kind !== 'battlecryAim');
  expect(new Set(visuals.map(i => i.event)).size).toBe(visuals.length);
});
it.each(['neutral-09', 'neutral-15', 'mage-15'])('does not aim untargeted/no battlecry %s', id => {
  const before = ready(); summon(before, 1);
  const result = play(before, id);
  const queue = buildAnimationQueue(result.events);
  expect(queue[0]?.kind).toBe('summon');
  expect(queue.some(s => s.kind === 'battlecryAim' || s.kind === 'castShow')).toBe(false);
});
it.each([false, true])('snapshots speed and reduced motion through the landing boundary, reduced=%s', reduced => {
  vi.useFakeTimers();
  const before = ready(); before.players[0].hero.damage = 5;
  const result = play(before, 'neutral-12', { target: { kind: 'hero', player: 0 } });
  let speeds = uniformSpeeds(.5);
  const playback = createAnimationPlayback(before, () => speeds);
  playback.start(before, result.state, result.events, reduced);
  speeds = uniformSpeeds(1);
  const factor = reduced ? .2 : 1;
  vi.advanceTimersByTime(450 * factor / .5);
  expect(playback.step.value).toMatchObject({ kind: 'battlecryAim', speed: .5, duration: 350 * factor / .5 });
  const rows = projectBoardTokens([], 0, result.state, playback.completed.value, playback.visibleItems.value);
  expect(rows[0]?.entry.card.id).toBe('neutral-12');
  expect(playback.completed.value.map(i => i.kind)).toEqual(['summon']);
  vi.runAllTimers();
  expect(playback.shown.value).toBe(result.state);
  expect(vi.getTimerCount()).toBe(0);
});
it.each(['skip', 'reset'] as const)('cancels %s on either side of the landing/aim boundary', cancel => {
  vi.useFakeTimers();
  for (const elapsed of [449, 450, 799, 800]) {
    const before = ready(); before.players[0].hero.damage = 5;
    const result = play(before, 'neutral-12', { target: { kind: 'hero', player: 0 } });
    const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
    playback.start(before, result.state, result.events);
    vi.advanceTimersByTime(elapsed);
    const release = playback.retainMotion();
    if (cancel === 'skip') playback.skip(); else playback.reset(before);
    release(); vi.runAllTimers();
    expect(playback.shown.value).toBe(cancel === 'skip' ? result.state : before);
    expect(playback.step.value).toBeUndefined();
    expect(playback.completed.value).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  }
});

it('does not advance a held landing while paused and ignores a stale release after skip', () => {
  vi.useFakeTimers();
  const before = ready(); before.players[0].hero.damage = 5;
  const result = play(before, 'neutral-12', { target: { kind: 'hero', player: 0 } });
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, result.state, result.events);
  const release = playback.retainMotion();
  vi.advanceTimersByTime(450); playback.pause(); release();
  vi.advanceTimersByTime(10000);
  expect(playback.step.value?.kind).toBe('summon');
  playback.resume();
  expect(playback.step.value?.kind).toBe('battlecryAim');
  playback.skip(); release(); vi.runAllTimers();
  expect(playback.shown.value).toBe(result.state);
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['skip', 'reset'] as const)('%s clears an actual landing hold before a new queue', cancel => {
  vi.useFakeTimers();
  const before = ready(); before.players[0].hero.damage = 5;
  const result = play(before, 'neutral-12', { target: { kind: 'hero', player: 0 } });
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, result.state, result.events);
  const staleRelease = playback.retainMotion();
  vi.advanceTimersByTime(450);
  expect(playback.step.value?.kind).toBe('summon');
  if (cancel === 'skip') playback.skip(); else playback.reset(before);
  playback.start(before, result.state, result.events);
  staleRelease();
  expect(playback.step.value?.kind).toBe('summon');
  vi.advanceTimersByTime(450);
  expect(playback.step.value?.kind).toBe('battlecryAim');
  playback.skip(); expect(vi.getTimerCount()).toBe(0);
});
