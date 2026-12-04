import { expect, test } from 'vitest';
import { createEffectApi, dispatch, getStat } from '../../src/engine/index';
import type { EntityRef } from '../../src/effects/index';
import { addCard, setup } from './copy-from-deck-fixture';

test('separate effects can copy the same original into independent cards and explicit registrations', () => {
  const { state, catalog, run } = setup(1);
  catalog.get('copy-power')!.abilities[0]!.effects.push({ type: 'copyFromDeck', side: 'enemy', count: 1 });
  const original = addCard(state, 1, 'deck');
  original.triggers = [{ ability: { trigger: { on: 'turnStart' }, effects: [{ type: 'gainArmor', amount: 1 }] },
    source: { kind: 'hero', player: 1 }, sourceType: 'spell', once: true, instanceId: state.nextInstanceId++ }];
  const result = run();
  expect(result.error).toBeUndefined();
  const [a, b] = result.state.players[0].hand;
  expect(result.state.players[1].deck).toEqual([original]);
  const ids = [original.instanceId, original.triggers[0]!.instanceId, a!.instanceId, b!.instanceId,
    a!.triggers![0]!.instanceId, b!.triggers![0]!.instanceId];
  expect(new Set(ids).size).toBe(6);
  expect(result.state.nextInstanceId - state.nextInstanceId).toBe(4);
  a!.triggers![0]!.ability.effects.push({ type: 'draw', count: 1 });
  expect(b!.triggers).toEqual([{ ...original.triggers[0]!, instanceId: b!.triggers![0]!.instanceId }]);
  expect(original.triggers[0]!.ability.effects).toHaveLength(1);
});

test('copies keep improvements, nested registrations and provenance, then play as independent instances', () => {
  const { state, catalog, run } = setup();
  const api = createEffectApi(state, catalog, []);
  const source: EntityRef = { kind: 'hero', player: 1 };
  for (let i = 0; i < 2; i++) {
    const original = addCard(state, 1, 'deck');
    const target: EntityRef = { kind: 'card', player: 1, zone: 'deck', instanceId: original.instanceId };
    api.addModifier(target, 'cost', 'add', -1, 'permanent', source);
    api.addModifier(target, 'attack', 'add', 4, { turns: 2 }, source);
    api.addModifier(target, 'health', 'add', 2, 'thisTurn', source);
    api.addTrigger(target, { trigger: { on: 'cardPlayed', who: 'source' },
      effects: [{ type: 'damage', target: 'enemyHero', amount: 1 }] }, true, source);
  }
  const before = structuredClone(state);
  const result = run();
  expect(result.error).toBeUndefined();
  const [a, b] = result.state.players[0].hand;
  expect(a).toBeDefined(); expect(b).toBeDefined();
  for (const copy of [a!, b!]) {
    expect(Object.keys(copy).sort()).toEqual(['cardId', 'instanceId', 'stats', 'triggers']);
    expect([getStat(copy.stats.cost!), getStat(copy.stats.attack!), getStat(copy.stats.health!)]).toEqual([1, 7, 7]);
    for (const name of ['cost', 'attack', 'health'] as const) {
      const originalModifier = state.players[1].deck[0]!.stats[name]!.modifiers[0]!;
      const modifier = copy.stats[name]!.modifiers[0]!;
      expect(modifier).toEqual({ ...originalModifier, id: modifier.id });
      expect(modifier.id).not.toBe(originalModifier.id);
    }
    expect(copy.triggers).toEqual(state.players[1].deck[0]!.triggers);
  }
  const modifierIds = [...result.state.players[1].deck, a!, b!]
    .flatMap(card => Object.values(card.stats).flatMap(stat => stat?.modifiers.map(entry => entry.id) ?? []));
  expect(new Set(modifierIds).size).toBe(modifierIds.length);
  const played = dispatch(result.state, { type: 'playCard', player: 0, instanceId: a!.instanceId }, catalog);
  expect(played.error).toBeUndefined();
  const minion = played.state.players[0].board[0]!;
  expect(minion.instanceId).toBe(a!.instanceId);
  expect([getStat(minion.stats.attack), getStat(minion.stats.health)]).toEqual([7, 7]);
  expect(played.state.players[0].manaSpent).toBe(1);
  expect(played.events.filter(event => event.type === 'heroDamaged')).toEqual([
    { type: 'heroDamaged', source, player: 1, amount: 1, armorAbsorbed: 0, healthDamage: 1 },
  ]);
  expect(minion.triggers).toEqual([]); // once is consumed only on the played copy
  expect(played.state.players[0].hand[0]!.triggers).toHaveLength(1);
  expect(played.state.players[1].deck).toEqual(before.players[1].deck);
  // Mutating every nested shape in one branch leaves its siblings and inputs intact.
  a!.stats.cost!.modifiers[0]!.source.player = 0;
  const duration = a!.stats.attack!.modifiers[0]!.duration;
  if (typeof duration !== 'object') throw new Error('Expected object duration');
  duration.turns = 99;
  a!.triggers![0]!.ability.effects.push({ type: 'gainArmor', amount: 99 });
  a!.triggers![0]!.source.player = 0;
  expect(b!.triggers![0]!.ability.effects).toHaveLength(1);
  expect(b!.triggers![0]!.source.player).toBe(1);
  expect(b!.stats.attack!.modifiers[0]!.duration).toEqual({ turns: 2 });
  expect(b!.stats.cost!.modifiers[0]!.source.player).toBe(1);
  expect(played.state.players[0].hand[0]).toEqual(b);
  expect(state).toEqual(before);
});

test('copied modifiers retain absolute expiry and follow their external living source', () => {
  const { state, catalog, run } = setup(1, 'enemy', 1);
  state.turn = 4;
  const original = addCard(state, 0, 'deck');
  const api = createEffectApi(state, catalog, []);
  api.summon(0, 'other');
  const source: EntityRef = { kind: 'minion', player: 0, zone: 'board', instanceId: state.players[0].board[0]!.instanceId };
  const target: EntityRef = { kind: 'card', player: 0, zone: 'deck', instanceId: original.instanceId };
  api.addModifier(target, 'cost', 'add', -1, 'thisTurn', source);
  api.addModifier(target, 'attack', 'add', 2, 'nextTurn', source);
  api.addModifier(target, 'health', 'add', 3, 'whileSourceAlive', source);
  const result = run();
  const copy = result.state.players[1].hand[0]!;
  expect(copy.stats.attack!.modifiers[0]!.expiresOnTurn).toBe(original.stats.attack!.modifiers[0]!.expiresOnTurn);
  expect(copy.stats.health!.modifiers[0]!.source).toEqual(source);
  // Advance turn boundaries without drawing: only cleanup should change improvements.
  for (const owner of result.state.players) owner.stats.drawsPerTurn.base = 0;
  let end = dispatch(result.state, { type: 'endTurn', player: 1 }, catalog);
  expect(end.error).toBeUndefined();
  expect(end.state.players[1].hand[0]!.stats.cost!.modifiers).toEqual([]);
  expect(end.state.players[1].hand[0]!.stats.attack!.modifiers).toHaveLength(1);
  end = dispatch(end.state, { type: 'endTurn', player: 0 }, catalog);
  end = dispatch(end.state, { type: 'endTurn', player: 1 }, catalog);
  expect(end.state.players[1].hand[0]!.stats.attack!.modifiers).toEqual([]);
  // Kill the external source through dispatch; both original and copy expire together.
  catalog.set('kill-source', { ...catalog.get('copy-power')!, id: 'kill-source',
    abilities: [{ trigger: { on: 'spell' }, effects: [{ type: 'destroy', target: { type: 'all', filter: { kind: 'minion' } } }] }] });
  end.state.players[0].heroPower = { cardId: 'kill-source', usedThisTurn: false };
  const killed = dispatch(end.state, { type: 'heroPower', player: 0 }, catalog);
  expect(killed.error).toBeUndefined();
  expect(killed.state.players[0].deck[0]!.stats.health!.modifiers).toEqual([]);
  expect(killed.state.players[1].hand[0]!.stats.health!.modifiers).toEqual([]);
});

test('auras are recalculated for the recipient hand instead of becoming permanent copied buffs', () => {
  const { state, catalog, run } = setup(1);
  const original = addCard(state, 1, 'deck');
  catalog.set('deck-aura', { ...catalog.get('unit')!, id: 'deck-aura', auras: [
    { scope: { kind: 'card', side: 'friendly', zone: 'deck' }, stat: 'cost', op: 'add', value: -1 },
    { scope: { kind: 'card', side: 'enemy', zone: 'hand' }, stat: 'attack', op: 'add', value: 2 },
  ] });
  const api = createEffectApi(state, catalog, []);
  api.summon(1, 'deck-aura');
  // A valid dispatch establishes the normal aura invariant before copying.
  const refreshed = dispatch(state, { type: 'playCard', player: 0, instanceId: addCard(state, 0, 'hand').instanceId }, catalog);
  expect(refreshed.error).toBeUndefined();
  expect(getStat(refreshed.state.players[1].deck[0]!.stats.cost!)).toBe(1);
  const result = dispatch(refreshed.state, { type: 'heroPower', player: 0 }, catalog);
  expect(result.error).toBeUndefined();
  const copy = result.state.players[0].hand[0]!;
  expect(getStat(copy.stats.cost!)).toBe(2);
  expect(getStat(copy.stats.attack!)).toBe(5);
  expect(copy.stats.cost!.modifiers).toEqual([]);
  expect(copy.stats.attack!.modifiers.every(entry => entry.aura)).toBe(true);
  expect(result.state.players[1].deck).toEqual(refreshed.state.players[1].deck);
  expect(original.stats).toEqual({});
});
