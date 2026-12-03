import { uniformSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { effectScope, shallowRef } from 'vue';
import { getStat, type MatchEvent } from '../../src/engine/index';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { buildAnimationQueue } from '../../src/ui/game/animationQueue';
import { useHistory } from '../../src/ui/game/useHistory';
import { play, ready, summon } from './animationFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
function fixture() {
  const before = ready(), target = summon(before, 1);
  before.players[1].board[0]!.damage = getStat(before.players[1].board[0]!.stats.health) - 1;
  const result = play(before, 'mage-06', { target });
  const state = shallowRef(before), events = shallowRef<MatchEvent[]>([]);
  const playback = createAnimationPlayback(before, () => uniformSpeeds(1)), scope = effectScope();
  const history = scope.run(() => useHistory(state, events, playback.busy))!;
  playback.start(before, result.state, result.events);
  state.value = result.state; events.value = result.events;
  return { result, state, events, playback, scope, history };
}
it('publishes death history only after all real action steps, including final board movement', () => {
  const f = fixture();
  const duration = buildAnimationQueue(f.result.events).reduce((sum, s) => sum + s.duration, 0);
  expect(f.history.value).toEqual([]);
  vi.advanceTimersByTime(duration - 1);
  expect(f.playback.step.value?.kind).toBe('move');
  expect(f.history.value).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(f.playback.busy.value).toBe(false);
  expect(f.history.value).toHaveLength(1);
  expect(f.history.value[0]!.outcomes.some(o => o.includes('погибает'))).toBe(true);
  f.scope.stop();
});
it('skip publishes exactly once, and reset clears pending history', () => {
  const f = fixture();
  f.playback.skip();
  expect(f.history.value).toHaveLength(1);
  vi.runAllTimers();
  expect(f.history.value).toHaveLength(1);
  f.scope.stop();
  const next = fixture();
  next.playback.reset(ready()); next.events.value = [];
  vi.runAllTimers();
  expect(next.history.value).toEqual([]);
  next.scope.stop();
});
