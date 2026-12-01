import { expect, test } from 'vitest';
import { ability, armor, fixture, hero } from './fixture';

test('deathrattles draw and summon a 2/1 after the entire wave has left the board', () => {
  const f = fixture();
  f.api.destroy(f.summon('lastDraw'));
  f.api.destroy(f.summon('lastSummon'));
  f.put('unit', 'deck');
  const result = f.play();
  expect(result.events.filter((event) => event.type === 'cardDrawn')).toHaveLength(1);
  const token = result.state.players[0].board[0]!;
  expect(token.cardId).toBe('token');
  expect([token.stats.attack.base, token.stats.health.base]).toEqual([2, 1]);
  expect(result.state.players[0].counters.minionsDiedThisMatch).toBe(2);
});

test('a damaging deathrattle produces a second wave with its own deathrattle', () => {
  const f = fixture();
  const first = f.summon('lastHit', 1);
  const second = f.summon('lastDraw');
  f.put('unit', 'deck');
  f.api.destroy(first);
  const result = f.play();
  const deaths = result.events.filter((event) => event.type === 'minionDied');
  expect(deaths.map((event) => event.instanceId)).toEqual([first.instanceId, second.instanceId]);
  expect(result.events.filter((event) => event.type === 'cardDrawn')).toHaveLength(1);
  expect(result.state.players.map((owner) => owner.board)).toEqual([[], []]);
});

test('a wave executes deathrattles by instanceId across both players, then death triggers', () => {
  const f = fixture();
  const first = f.summon('unit', 1), second = f.summon('unit');
  for (const [ref, amount] of [[first, 2], [second, 3]] as const) {
    f.api.addTrigger(ref, ability({ on: 'deathrattle' }, armor(amount)), true, ref);
    f.api.destroy(ref);
  }
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'minionDied', who: 'any' }, armor(5)), false, hero(0));
  const result = f.end();
  const gains = result.events.flatMap((event) => event.type === 'armorGained' ? [[event.player, event.amount]] : []);
  expect(gains).toEqual([[1, 2], [0, 3], [0, 5], [0, 5]]);
  expect(f.end()).toEqual(result);
});

test('silenced disables intrinsic and registered deathrattles', () => {
  const f = fixture();
  const source = f.summon('lastSummon');
  f.api.addTrigger(source, ability({ on: 'deathrattle' }, armor(20)), false, source);
  f.api.addStatus(source, 'silenced', 'permanent', source);
  f.api.destroy(source);
  const result = f.end();
  expect(result.state.players[0].board).toEqual([]);
  expect(result.state.players[0].hero.armor).toBe(0);
});


test('an endless sequence of death waves shares the action activation limit', () => {
  const f = fixture();
  f.api.destroy(f.summon('lastLoop'));
  const result = f.end();
  expect(result.events.filter((event) => event.type === 'minionDied')).toHaveLength(201);
  expect(result.events.filter((event) => event.type === 'triggerLimitReached')).toHaveLength(1);
  expect(result.state.players[0].board).toEqual([]);
});
