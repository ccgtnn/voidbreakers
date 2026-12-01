import { expect, test } from 'vitest';
import { dispatch, getStat } from '../../../src/engine/index';
import { ability, armor, catalog, fixture, hero } from './fixture';

test('afterSpell buffs only after friendly spell effects finish', () => {
  const f = fixture();
  f.summon('mage');
  const spell = f.play();
  expect(getStat(spell.state.players[0].board[0]!.stats.attack)).toBe(4);
  expect(spell.events.findIndex((event) => event.type === 'armorGained'))
    .toBeLessThan(spell.events.findIndex((event) => event.type === 'spellResolved'));
  const minion = f.play('unit');
  expect(getStat(minion.state.players[0].board[0]!.stats.attack)).toBe(3);
  expect(minion.events.some((event) => event.type === 'spellResolved')).toBe(false);
  f.state.activePlayer = 1;
  const enemy = f.run({ type: 'playCard', player: 1, instanceId: f.put('spell', 'hand', 1) });
  expect(getStat(enemy.state.players[0].board[0]!.stats.attack)).toBe(3);
});

test('turnEnd triggers before the opponent starts and only on the owner turn', () => {
  const f = fixture();
  f.summon('end'); f.summon('end', 1);
  const result = f.end();
  expect(result.state.players.map((owner) => owner.hero.armor)).toEqual([4, 0]);
  expect(result.events.findIndex((event) => event.type === 'armorGained'))
    .toBeLessThan(result.events.findIndex((event) => event.type === 'turnStarted'));
});

test('turnStart destroys all minions, then settles deathrattles', () => {
  const f = fixture();
  f.summon('start', 1); f.summon('unit'); f.summon('lastSummon');
  const result = f.end();
  expect(result.state.players[0].board.map((entry) => entry.cardId)).toEqual(['token']);
  expect(result.state.players[1].board).toEqual([]);
  expect(result.events.filter((event) => event.type === 'minionDied')).toHaveLength(3);
});

test('player once trigger waits for the next owner turn and fires exactly once', () => {
  const f = fixture();
  const once = ability({ on: 'turnStart', whose: 'friendly' }, armor(7));
  const id = f.state.nextInstanceId;
  f.api.addTrigger({ kind: 'player', player: 0 }, once, true, hero(0));
  expect(f.state.players[0].triggers[0]!.instanceId).toBe(id);
  const other = f.end();
  expect(other.state.players[0].hero.armor).toBe(0);
  const own = dispatch(other.state, { type: 'endTurn', player: 1 }, catalog);
  expect(own.state.players[0].hero.armor).toBe(7);
  expect(own.state.players[0].triggers).toEqual([]);
  const again = dispatch(dispatch(own.state, { type: 'endTurn', player: 0 }, catalog).state,
    { type: 'endTurn', player: 1 }, catalog);
  expect(again.state.players[0].hero.armor).toBe(7);
});

test('explicit hand/deck activeIn triggers; default board abilities remain inactive there', () => {
  const f = fixture();
  f.put('end'); f.put('end', 'deck'); f.put('hand'); f.put('deck', 'deck');
  const result = f.end();
  expect(result.state.players[0].hero.armor).toBe(5);
});

test('simultaneous triggers use owner instance order, including player registrations', () => {
  const f = fixture();
  f.summon('end', 1); // Earlier opponent entity does not match this turn.
  f.put('deck', 'deck');
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'turnEnd', whose: 'friendly' }, armor(9)), false, hero(0));
  f.summon('end');
  const result = f.end();
  expect(result.events.flatMap((event) => event.type === 'armorGained' ? [event.amount] : [])).toEqual([3, 9, 4]);
  expect(f.end()).toEqual(result);
});

test('one action budget includes the initiating trigger and stops a draw chain at 200', () => {
  const f = fixture();
  f.summon('loop');
  f.state.players[0].stats.handLimit.base = 500;
  for (let i = 0; i < 250; i++) f.put('unit', 'deck');
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'turnEnd', whose: 'friendly' },
    [{ type: 'draw', count: 1 }]), true, hero(0));
  const result = f.end();
  expect(result.events.filter((event) => event.type === 'cardDrawn')).toHaveLength(200);
  expect(result.events.filter((event) => event.type === 'triggerLimitReached')).toHaveLength(1);
  expect(result.state.players[0].deck).toHaveLength(50);
  expect(f.end().events).toEqual(result.events);
});

test('an infinite create/draw feedback loop is cut off after exactly 200 activations', () => {
  const f = fixture();
  f.state.players[0].stats.handLimit.base = 500;
  f.put('unit', 'deck');
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'turnEnd', whose: 'friendly' },
    [{ type: 'draw', count: 1 }]), true, hero(0));
  f.api.addTrigger({ kind: 'player', player: 0 }, ability({ on: 'cardDrawn', who: 'any' }, [
    { type: 'createCard', cardId: 'unit', zone: 'deck' }, { type: 'draw', count: 1 },
  ]), false, hero(0));
  const result = f.end();
  expect(result.events.filter((event) => event.type === 'cardDrawn')).toHaveLength(200);
  expect(result.events.filter((event) => event.type === 'triggerLimitReached')).toHaveLength(1);
});

test('the 200 activation budget is shared by turnEnd and the following turnStart', () => {
  const f = fixture();
  for (let i = 0; i < 199; i++) f.api.addTrigger({ kind: 'player', player: 0 },
    ability({ on: 'turnEnd', whose: 'friendly' }, armor(1)), true, hero(0));
  for (let i = 0; i < 2; i++) f.api.addTrigger({ kind: 'player', player: 1 },
    ability({ on: 'turnStart', whose: 'friendly' }, armor(1)), true, hero(1));
  const result = f.end();
  expect(result.state.players.map((owner) => owner.hero.armor)).toEqual([199, 1]);
  expect(result.events.filter((event) => event.type === 'triggerLimitReached')).toHaveLength(1);
});
