import { uniformSpeeds } from './speedFixture';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as ai from '../../src/ai/index';
import { getStat } from '../../src/engine/index';
import { createAnimationPlayback } from '../../src/ui/game/animationPlayback';
import { createBotRunner } from '../../src/ui/game/botRunner';
import { catalog } from '../../src/ui/game/catalog';
import { ready, run, summon } from './animationFixture';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
function combat() {
  const before = ready();
  const card = [...catalog.values()].find(c => c.type === 'minion'
    && JSON.stringify(c.abilities).includes('deathrattle') && JSON.stringify(c.abilities).includes('summon'))!;
  const attacker = summon(before, 0, card.id), defender = summon(before, 1);
  for (const owner of before.players) for (const minion of owner.board) minion.damage = getStat(minion.stats.health) - 1;
  return { before, result: run(before, { type: 'attack', player: 0, attacker, defender }) };
}
it('holds the same before snapshot through all phases and commits once', () => {
  const { before, result } = combat(), playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  playback.start(before, result.state, result.events);
  expect(playback.step.value?.kind).toBe('attack');
  vi.advanceTimersByTime(350);
  expect(playback.step.value?.kind).toBe('impact');
  vi.advanceTimersByTime(500);
  expect(playback.step.value?.kind).toBe('death');
  vi.advanceTimersByTime(450);
  expect(playback.step.value?.kind).toBe('summon');
  expect(playback.shown.value).toBe(before);
  vi.advanceTimersByTime(300);
  expect(playback.shown.value).toBe(result.state);
  expect(playback.busy.value).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
it.each([500, 1600])('bot waits for queue %i ms to finish and then pauses 700 ms', duration => {
  const { before, result } = combat(), playback = createAnimationPlayback(before, () => uniformSpeeds(1));
  const events = duration === 500 ? result.events.filter(e => e.type === 'minionDamaged') : result.events;
  playback.start(before, result.state, events);
  vi.spyOn(ai, 'chooseAction').mockReturnValue({ type: 'endTurn', player: 0 });
  const send = vi.fn(() => { expect(playback.busy.value).toBe(false); return true; });
  const runner = createBotRunner({ read: () => ({ state: result.state, bot: 0 }), catalog,
    act: send, error: () => undefined, isAnimating: () => playback.busy.value });
  runner.update();
  vi.advanceTimersByTime(duration + 700 - 1);
  expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(send).toHaveBeenCalledOnce();
  runner.stop(); playback.skip();
});
