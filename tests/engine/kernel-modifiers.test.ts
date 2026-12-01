import { expect, test } from 'vitest';
import type { Ability, Duration, EntityRef } from '../../src/effects/index';
import { createStat, dispatch, getStat } from '../../src/engine/index';
import { hero, kernelCatalog, player, setup } from './kernel-fixture';

test('modifiers target minion, hero, player, weapon and lazy card stats using catalog bases', () => {
  const { api, state, summon } = setup();
  const minion = summon(0);
  api.createCard(0, 'unit', 'hand');
  api.createCard(0, 'blade', 'deck');
  state.players[0].weapon = { instanceId: 99, cardId: 'blade', stats: { attack: createStat(4), durability: createStat(3) } };
  const hand: EntityRef = { kind: 'card', player: 0, instanceId: state.players[0].hand[0]!.instanceId, zone: 'hand' };
  const deck: EntityRef = { kind: 'card', player: 0, instanceId: state.players[0].deck[0]!.instanceId, zone: 'deck' };
  expect(state.players[0].hand[0]!.stats).toEqual({});
  api.addModifier(hand, 'cost', 'add', -1, 'permanent', minion);
  api.addModifier(deck, 'durability', 'multiply', 2, 'nextTurn', minion);
  api.addModifier(minion, 'attack', 'add', 2, 'thisTurn', hero);
  api.addModifier(hero, 'health', 'set', 40, 'permanent', minion);
  api.addModifier(player, 'maxMana', 'add', 1, 'nextTurn', minion);
  api.addModifier({ kind: 'weapon', player: 0, instanceId: 99 }, 'attack', 'multiply', 2, 'permanent', minion);
  expect(getStat(state.players[0].hand[0]!.stats.cost!)).toBe(1);
  expect(getStat(state.players[0].deck[0]!.stats.durability!)).toBe(6);
  expect(getStat(state.players[0].board[0]!.stats.attack)).toBe(5);
  expect(getStat(state.players[0].hero.maxHealth)).toBe(40);
  expect(getStat(state.players[0].stats.maxMana)).toBe(11);
  expect(getStat(state.players[0].weapon.stats.attack)).toBe(8);
  expect(state.players[0].hand[0]!.stats.cost!.modifiers[0]!.source).toEqual(minion);
});

test('thisTurn expires everywhere while longer durations survive the current owner turn', () => {
  const { api, state, summon } = setup();
  const minion = summon(0);
  api.createCard(0, 'unit', 'hand');
  api.createCard(0, 'blade', 'deck');
  state.players[0].weapon = { instanceId: 99, cardId: 'blade', stats: { attack: createStat(4), durability: createStat(3) } };
  const refs: EntityRef[] = [hero, player, minion, { kind: 'weapon', player: 0, instanceId: 99 },
    { kind: 'card', player: 0, instanceId: state.players[0].hand[0]!.instanceId, zone: 'hand' },
    { kind: 'card', player: 0, instanceId: state.players[0].deck[0]!.instanceId, zone: 'deck' }];
  const durations: Duration[] = ['thisTurn', 'permanent', 'nextTurn', { turns: 2 }, 'whileSourceAlive'];
  for (const ref of refs) for (const duration of durations) api.addModifier(ref, 'attack', 'add', 1, duration, hero);
  api.addStatus(minion, 'stealth', 'thisTurn', hero);
  api.addStatus(hero, 'stealth', 'nextTurn', hero);
  state.players[0].counters.cardsPlayedThisTurn = 2;
  state.players[0].counters.spellsCastThisMatch = 5;
  const before = structuredClone(state);
  const result = dispatch(state, { type: 'endTurn', player: 0 }, kernelCatalog);
  expect(state).toEqual(before);
  const owner = result.state.players[0];
  for (const stats of [owner.hero.stats, owner.stats, owner.board[0]!.stats, owner.weapon!.stats,
    owner.hand[0]!.stats, owner.deck[0]!.stats]) {
    expect(stats.attack!.modifiers.map((entry) => entry.duration)).toEqual(durations.slice(1));
  }
  expect(owner.board[0]!.statuses).toEqual([]);
  expect(owner.hero.statuses[0]!.duration).toBe('nextTurn');
  expect(owner.counters).toEqual({ cardsPlayedThisTurn: 2, spellsCastThisMatch: 5 });
  expect(JSON.parse(JSON.stringify(result.state))).toEqual(result.state);
});

test('statuses apply to heroes/minions, remove all matching entries and ignore stale refs', () => {
  const { api, state, summon } = setup();
  const minion = summon(0);
  for (const target of [hero, minion]) {
    api.addStatus(target, 'frozen', 'permanent', hero);
    api.addStatus(target, 'frozen', 'nextTurn', hero);
    expect(api.hasStatus(target, 'frozen')).toBe(true);
    api.removeStatus(target, 'frozen');
    expect(api.hasStatus(target, 'frozen')).toBe(false);
  }
  state.players[0].board.length = 0;
  const snapshot = structuredClone(state);
  api.addStatus(minion, 'immune', 'permanent', hero);
  api.addModifier(minion, 'attack', 'add', 9, 'permanent', hero);
  api.removeStatus(minion, 'immune');
  expect(api.hasStatus(minion, 'immune')).toBe(false);
  expect(state).toEqual(snapshot);
});

test('spellDamage sums friendly keyword values and player stat, excluding dead/removed enemies', () => {
  const { api, state, summon } = setup();
  const mage = summon(0, 'mage');
  summon(0, 'mage');
  summon(1, 'mage');
  api.addModifier(player, 'spellDamage', 'add', 2, 'permanent', hero);
  expect(api.spellDamage(0)).toBe(8);
  api.destroy(mage);
  expect(api.spellDamage(0)).toBe(5);
  state.players[0].board.pop();
  expect(api.spellDamage(0)).toBe(2);
});

test('triggers store independent ability/source snapshots for source and player; no execution', () => {
  const { api, state, summon, events } = setup();
  const minion = summon(0);
  const ability: Ability = { trigger: { on: 'turnStart', whose: 'friendly' }, effects: [{ type: 'draw', count: 1 }] };
  const snapshot = structuredClone(ability);
  api.addTrigger(minion, ability, true, minion);
  api.addTrigger(player, ability, false, minion);
  ability.effects.length = 0;
  expect(state.players[0].board[0]!.triggers).toEqual([{ ability: snapshot, once: true, source: minion, sourceType: 'minion' }]);
  expect(state.players[0].triggers).toEqual([{ ability: snapshot, once: false, source: minion, sourceType: 'minion', instanceId: state.nextInstanceId - 1 }]);
  expect(events).toHaveLength(1);
  api.destroy(minion);
  api.addTrigger(minion, ability, true, hero);
  expect(state.players[0].board[0]!.triggers).toHaveLength(1);
});
